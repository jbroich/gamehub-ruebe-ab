import { moveFrom, type Seat } from "../../../shared/minigames/balance.ts";
import {
  judgePull,
  layerCount,
  layerOf,
  placeOf,
  slotCount,
  stackSizes,
  takeBarrel,
  type Barrels,
  type Verdict,
} from "../../../shared/minigames/barrel-stack.ts";
import {
  findCollapse,
  wobblyStack as rules,
  pullLock,
  handOf,
  sideOf,
  type Course,
  type Situation,
} from "../../../shared/minigames/wobbly-stack.ts";
import { stepsPerSecond, type Pawn } from "../../../shared/movement.ts";
import { dropFirst, toppleOver, type Fall } from "../toppling.ts";
import {
  findGap,
  poseAfterPull,
  poseAtRest,
  shapeOf,
  type Gap,
  type Pose,
} from "./stack-pose.ts";

/** While a new stack is pushed in: first, the old one is out of the way. */
const pushSteps = { from: 9, until: 28 } as const;
/** So long, a sign that is new pops up. */
const popSteps = 9;

const knownVerdicts = new WeakMap<Barrels, readonly (Verdict | undefined)[]>();

/** What every barrel says about itself. Both players see the same. */
export function listVerdicts(
  barrels: Barrels,
): readonly (Verdict | undefined)[] {
  // Every frame asks for them, but they only change with a pull.
  const known = knownVerdicts.get(barrels);
  if (known) return known;
  const verdicts = barrels.map((isThere, slot) =>
    isThere ? judgePull(barrels, slot) : undefined,
  );
  knownVerdicts.set(barrels, verdicts);
  return verdicts;
}

/** Which barrel whoever has the turn points at right now. */
export function findChosen(
  { phase, turn, barrels }: Situation,
  pawns: readonly Pawn[],
): { readonly slot: number; readonly verdict: Verdict } | undefined {
  const pawn = pawns[turn];
  if (phase !== "CHOOSING" || !pawn || pawn.staggerSteps > 0) return undefined;
  const { slot } = handOf(pawn, turn);
  const verdict = listVerdicts(barrels)[slot];
  return verdict && { slot, verdict };
}

/** Where everything would go if somebody pulled out the one they point at. */
export interface Threat {
  /** Where the arrow is, on the board that would fall. */
  readonly seat: Seat;
  /** -1 or 1 if it would tip over, 0 if it would come straight down first. */
  readonly side: number;
}

export function findThreat(
  situation: Situation,
  pawns: readonly Pawn[],
): Threat | undefined {
  const chosen = findChosen(situation, pawns);
  if (chosen?.verdict !== "FALLS") return undefined;
  const { barrels, turn } = situation;
  const collapse = findCollapse(takeBarrel(barrels, chosen.slot), turn);
  if (!collapse) return undefined;
  const { layer, isEmpty } = collapse;
  const side = isEmpty ? 0 : collapse.side;
  const { boards } = shapeOf(barrels, poseAtRest(barrels));
  const board = boards[layer] ?? ground;
  // Next to the board and above it, where neither a barrel nor the rope is.
  const reach = (side || -sideOf(turn)) * (stackSizes.board.halfWidth + 0.35);
  return { seat: moveFrom(board, reach, 0.45), side };
}

/** How far a whole new stack is in, from 0 to 1, with its boards and eggs. */
export function findArrival({ phase, since }: Situation, step: number): number {
  if (phase !== "ARRIVING") return 1;
  const { from, until } = pushSteps;
  return Math.min(1, Math.max(0, (step - since - from) / (until - from)));
}

/** A board between two steps. */
export interface BoardView {
  /** The middle of its bottom, if it was straight. */
  readonly seat: Seat;
  readonly gap: Gap;
  /** How deep it hangs in the middle of the gap, in meters. */
  readonly sag: number;
}

/** A barrel that still stands. */
export interface BarrelView {
  readonly slot: number;
  /** The middle of its bottom. */
  readonly seat: Seat;
  /** Nothing once it does not matter anymore. */
  readonly verdict: Verdict | undefined;
  /** How large its sign is. A new one pops up, so that nobody misses it. */
  readonly signSize: number;
}

/** Everything that still stands, between two steps. */
export interface StackView {
  readonly situation: Situation;
  readonly barrels: readonly BarrelView[];
  readonly boards: readonly BoardView[];
  /** The bottom of the tray, as long as it is up there. */
  readonly tray?: Seat;
}

/** How far a board hangs down at a place along it. */
export function sagAt({ gap, sag }: BoardView, x: number): number {
  const { from, to } = gap;
  if (x <= from || x >= to) return 0;
  const share = (x - from) / (to - from);
  return sag * 4 * share * (1 - share);
}

const knownBefore = new WeakMap<Barrels, Barrels>();

/** What was there before the last pull. */
function putBack({ barrels, pulled }: Situation): Barrels {
  const known = knownBefore.get(barrels);
  if (known) return known;
  const before = barrels.map(
    (isThere, slot) => isThere || slot === pulled?.slot,
  );
  knownBefore.set(barrels, before);
  return before;
}

function poseOf(situation: Situation, step: number): Pose {
  const { barrels, pulled } = situation;
  if (!pulled || step < pulled.outAt) return poseAtRest(barrels);
  return poseAfterPull(barrels, {
    before: putBack(situation),
    side: sideOf(pulled.by),
    seconds: secondsSince(step, pulled.outAt),
  });
}

/** @param step With fractions, as in `Moment`. */
export function viewStack(course: Course, step: number): StackView {
  const situation = course.at(Math.floor(step));
  const { barrels, collapse, pulled } = situation;
  const pose = poseOf(situation, step);
  const { floors, boards: seats, top } = shapeOf(barrels, pose);

  const standing = collapse ? collapse.layer : layerCount;
  const boards = seats.slice(0, standing).map((seat, layer): BoardView => ({
    seat,
    gap: findGap(barrels, layer),
    sag: pose.sags[layer] ?? 0,
  }));
  const verdicts = collapse ? [] : listVerdicts(barrels);
  const age = pulled ? step - pulled.outAt : Infinity;
  const pop = Math.min(1, Math.max(0, age / popSteps));
  const last = pulled && age >= 0 ? listVerdicts(putBack(situation)) : verdicts;

  const views = Array.from({ length: slotCount }, (_, slot) => slot)
    .filter((slot) => barrels[slot] && layerOf(slot) <= standing)
    .map((slot): BarrelView => {
      const layer = layerOf(slot);
      const x = placeOf(slot);
      const seat = moveFrom(floors[layer] ?? ground, x, 0);
      const below = boards[layer - 1];
      const sag = below ? sagAt(below, x) : 0;
      const isNew = verdicts[slot] !== last[slot];
      return {
        slot,
        seat: { ...seat, y: seat.y - sag },
        verdict: verdicts[slot],
        signSize: isNew ? 1 + 0.6 * Math.sin(Math.PI * pop) : 1,
      };
    });
  const highest = boards.at(-1);
  const sag = highest ? sagAt(highest, 0) : 0;
  return {
    situation,
    barrels: views,
    boards,
    ...(!collapse && { tray: { ...top, y: top.y - sag } }),
  };
}

const ground: Seat = { x: 0, y: 0, angle: 0 };

/**
 * How far the barrel is out that somebody pulls right now, from 0 to 1. A page
 * knows about its own pull before the server has told anything.
 */
export function findPull(
  { phase, since, turn, pulled }: Situation,
  pawns: readonly Pawn[],
  step: number,
): { slot: number; by: number; share: number } | undefined {
  if (phase === "PULLING" && pulled) {
    const share = Math.min(1, (step - since) / rules.pullSteps);
    return { slot: pulled.slot, by: pulled.by, share };
  }
  const pawn = pawns[turn];
  if (phase !== "CHOOSING" || !pawn?.hand || pawn.staggerSteps === 0) {
    return undefined;
  }
  const steps = pullLock - pawn.staggerSteps;
  const share = Math.min(1, steps / rules.pullSteps);
  return { slot: pawn.hand.slot, by: turn, share };
}

/** What comes down, and how. */
export interface Downfall {
  readonly barrels: readonly { readonly slot: number; readonly fall: Fall }[];
  readonly boards: readonly { readonly layer: number; readonly fall: Fall }[];
  readonly tray: Fall;
}

const knownDownfalls = new WeakMap<Situation, Downfall>();

/** Nothing as long as the stack stands. */
export function findDownfall(situation: Situation): Downfall | undefined {
  const { collapse, barrels } = situation;
  if (!collapse) return undefined;
  const known = knownDownfalls.get(situation);
  if (known) return known;
  const { layer, side, isEmpty } = collapse;
  // From where everything was before the barrel came out.
  const before = putBack(situation);
  const { floors, boards, top } = shapeOf(before, poseAtRest(before));
  const fallen = Array.from({ length: slotCount }, (_, slot) => slot).filter(
    (slot) => barrels[slot] && layerOf(slot) > layer,
  );
  const seats = [
    ...fallen.map((slot) =>
      moveFrom(floors[layerOf(slot)] ?? top, placeOf(slot), 0),
    ),
    ...boards.slice(layer),
    top,
  ];
  // From bottom to top, because the upper end is the fastest.
  const order = [...seats.keys()].toSorted(
    (one, other) => (seats[one]?.y ?? 0) - (seats[other]?.y ?? 0),
  );
  const sorted = order.map((index) => seats[index] ?? ground);
  const lowest = boards[layer] ?? top;
  const falls = isEmpty
    ? dropFirst(sorted, stackSizes.barrel.height, (landed) =>
        toppleOver(landed, moveFrom(landed[0] ?? ground, side * 0.4, 0), side),
      )
    : toppleOver(sorted, moveFrom(lowest, findEdge(barrels, layer), 0), side);
  const fallOf = (index: number) => {
    const fall = falls[order.indexOf(index)];
    if (!fall) throw new Error(`Nothing falls at ${index}`);
    return fall;
  };
  const downfall: Downfall = {
    barrels: fallen.map((slot, index) => ({ slot, fall: fallOf(index) })),
    boards: boards.slice(layer).map((_, index) => ({
      layer: layer + index,
      fall: fallOf(fallen.length + index),
    })),
    tray: fallOf(seats.length - 1),
  };
  knownDownfalls.set(situation, downfall);
  return downfall;
}

/** The inner side of the only barrel that is left there. */
function findEdge(barrels: Barrels, layer: number): number {
  const slot = barrels.findIndex(
    (isThere, other) => isThere && layerOf(other) === layer,
  );
  const place = placeOf(Math.max(0, slot));
  return place - Math.sign(place) * (stackSizes.barrel.radius - 0.1);
}

export const secondsSince = (step: number, since: number) =>
  (step - since) / stepsPerSecond;

/** Where the hands of whoever pulls are, so that the rope begins there. */
export function findGrip(position: number): { x: number; y: number } {
  return { x: sideOf(position) * (rules.distance - 0.7), y: 0.88 };
}
