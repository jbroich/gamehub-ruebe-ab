import type { Seat } from "../../../shared/minigames/balance.ts";
import {
  findWidestGap,
  layerCount,
  layerOf,
  placeOf,
  shapeOfStack,
  slotCount,
  stackSizes,
  type Gap,
} from "../../../shared/minigames/barrel-stack.ts";
import {
  wobblyStack as rules,
  pullLock,
  findRisk,
  handOf,
  sideOf,
  type Course,
  type Situation,
} from "../../../shared/minigames/wobbly-stack.ts";
import { stepsPerSecond, type Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../moment.ts";
import { plungeInto, toppleOver, type Fall } from "../toppling.ts";

/** From here on, everybody sees that it does not take much anymore. */
export const scary = 0.6;
/** From here on, somebody who pulls gets away with it, but just so. */
const close = 0.8;
/** While new barrels are pushed in: first, the old ones are out of the way. */
const pushSteps = { from: 9, until: 28 } as const;

/** What would happen if somebody pulled right now. */
export type Risk = "HOLDS" | "CLOSE" | "FALLS";
export const riskColors: Readonly<Record<Risk, string>> = {
  HOLDS: "#5fd13a",
  CLOSE: "#ffd21f",
  FALLS: "#ff3b1f",
};

const knownRisks = new WeakMap<Situation, Map<number, Risk>>();

/** Every frame asks several times, and a step has only one answer. */
export function judgeRisk(situation: Situation, slot: number): Risk {
  const risks = knownRisks.get(situation) ?? new Map<number, Risk>();
  knownRisks.set(situation, risks);
  const known = risks.get(slot);
  if (known) return known;
  const strain = findRisk(situation, slot);
  const risk = strain >= 1 ? "FALLS" : strain >= close ? "CLOSE" : "HOLDS";
  risks.set(slot, risk);
  return risk;
}

/** The risk of whoever chooses right now. Everybody may see it. */
export function findCurrentRisk(
  course: Course,
  { pawns, step }: Pick<Moment, "pawns" | "step">,
): Risk | undefined {
  const situation = course.at(Math.floor(step));
  const { phase, turn, stack } = situation;
  const pawn = pawns[turn];
  if (phase !== "CHOOSING" || !pawn || pawn.staggerSteps > 0) return undefined;
  const { slot } = handOf(pawn, turn);
  return stack.barrels[slot] ? judgeRisk(situation, slot) : undefined;
}

/**
 * How far a barrel is in that is being pushed back into the stack, from 0 to 1.
 * All the others are at 1.
 */
export function findReturn(
  { phase, since, returned }: Situation,
  slot: number,
  step: number,
): number {
  if (phase !== "REFILLING" || !returned?.includes(slot)) return 1;
  const { from, until } = pushSteps;
  return Math.min(1, Math.max(0, (step - since - from) / (until - from)));
}

/** How far a whole new stack is in, from 0 to 1, with its boards and eggs. */
export function findArrival(situation: Situation, step: number): number {
  const [slot] = situation.returned ?? [];
  if (situation.pullCount > 0 || slot === undefined) return 1;
  return findReturn(situation, slot, step);
}

/** How deep a board sags in the middle of a gap before it snaps, in meters. */
const deepestSag = 0.17;

/** A board between two steps. */
export interface BoardView {
  /** The middle of its bottom, if it was straight. */
  readonly seat: Seat;
  readonly gap: Gap;
  /** From 0 for straight to 1 for broken. */
  readonly bend: number;
}

/** Everything that still stands, between two steps. */
export interface StackView {
  readonly situation: Situation;
  /** The barrels by their slots, relative to the middle of their bottoms. */
  readonly barrels: readonly { readonly slot: number; readonly seat: Seat }[];
  readonly boards: readonly BoardView[];
  /** The bottom of the tray, as long as it is up there. */
  readonly tray?: Seat;
}

/** How far a board hangs down at a place along it. */
export function sagAt({ gap, bend }: BoardView, x: number): number {
  const { from, to } = gap;
  if (x <= from || x >= to || bend <= 0) return 0;
  const share = (x - from) / (to - from);
  return deepestSag * bend * 4 * share * (1 - share);
}

/** Walks along a surface. */
function moveAlong({ x, y, angle }: Seat, distance: number): Seat {
  return {
    x: x + distance * Math.cos(angle),
    y: y - distance * Math.sin(angle),
    angle,
  };
}

/** @param step With fractions, as in `Moment`. */
export function viewStack(course: Course, step: number): StackView {
  const before = course.at(Math.floor(step));
  const after = course.at(Math.ceil(step));
  // Whatever falls or is gone does so at one moment.
  const isSmooth = after.stack.barrels.every(
    (isThere, slot) => isThere === before.stack.barrels[slot],
  );
  const share = isSmooth ? step - Math.floor(step) : 0;
  const [shape, next] = [before.stack, after.stack].map(shapeOfStack);
  if (!shape || !next) throw new Error("There is no stack");
  const blend = (from: Seat | undefined, to: Seat | undefined): Seat => {
    const [start = ground, end = ground] = [from, to];
    return {
      x: start.x + (end.x - start.x) * share,
      y: start.y + (end.y - start.y) * share,
      angle: start.angle + (end.angle - start.angle) * share,
    };
  };

  const { collapse } = before;
  const standing = collapse ? collapse.layer : layerCount;
  const boards = Array.from({ length: standing }, (_, layer): BoardView => {
    const { barrels, bends } = before.stack;
    const from = bends[layer]?.sway ?? 0;
    const to = after.stack.bends[layer]?.sway ?? from;
    return {
      seat: blend(shape.boards[layer], next.boards[layer]),
      gap: findWidestGap(barrels, layer),
      bend: from + (to - from) * share,
    };
  });
  const barrels = Array.from({ length: slotCount }, (_, slot) => slot)
    .filter((slot) => before.stack.barrels[slot])
    .map((slot) => {
      const layer = layerOf(slot);
      const floor = blend(shape.floors[layer], next.floors[layer]);
      const x = placeOf(slot);
      const seat = moveAlong(floor, x);
      const below = boards[layer - 1];
      const sag = below ? sagAt(below, x) : 0;
      return { slot, seat: { ...seat, y: seat.y - sag } };
    });
  const highest = boards.at(-1);
  const top = blend(shape.top, next.top);
  const sag = highest ? sagAt(highest, 0) : 0;
  return {
    situation: before,
    barrels,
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
    return { ...pulled, share };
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
  /** The two halves of the board that snapped, if that was the reason. */
  readonly halves?: readonly [left: Fall, right: Fall];
  /** Where it snapped, along the board. */
  readonly breaksAt: number;
}

const knownDownfalls = new WeakMap<Situation, Downfall>();

/** Nothing as long as the stack stands. */
export function findDownfall(situation: Situation): Downfall | undefined {
  const { collapse, stack } = situation;
  if (!collapse) return undefined;
  const known = knownDownfalls.get(situation);
  if (known) return known;
  const { layer, side } = collapse;
  const gap = findWidestGap(stack.barrels, layer);
  const breaksAt = (gap.from + gap.to) / 2;
  const isSnapped = side === 0;
  const broken = collapse.boards[0]?.seat ?? collapse.tray;
  const boards = isSnapped ? collapse.boards.slice(1) : collapse.boards;
  const things = [
    ...collapse.barrels.map(({ seat }) => seat),
    ...boards.map(({ seat }) => seat),
    collapse.tray,
  ];
  // From bottom to top, because the upper end is the fastest.
  const order = [...things.keys()].toSorted(
    (one, other) => (things[one]?.y ?? 0) - (things[other]?.y ?? 0),
  );
  const seats = order.map((index) => things[index] ?? ground);
  const edge = side * (Math.abs(findEdge(stack.barrels, layer, side)) - 0.1);
  const hinge = moveAlong(broken, edge);
  const falls = isSnapped
    ? plungeInto(seats, broken.x + breaksAt)
    : toppleOver(seats, hinge, side);
  const fallOf = (index: number) => {
    const fall = falls[order.indexOf(index)];
    if (!fall) throw new Error(`Nothing falls at ${index}`);
    return fall;
  };
  const barrelCount = collapse.barrels.length;
  const downfall: Downfall = {
    barrels: collapse.barrels.map(({ slot }, index) => ({
      slot,
      fall: fallOf(index),
    })),
    boards: boards.map((board, index) => ({
      layer: board.layer,
      fall: fallOf(barrelCount + index),
    })),
    tray: fallOf(things.length - 1),
    ...(isSnapped && { halves: snap(broken, breaksAt) }),
    breaksAt,
  };
  knownDownfalls.set(situation, downfall);
  return downfall;
}

/** The outer side of the last barrel on that side. */
function findEdge(
  barrels: readonly boolean[],
  layer: number,
  side: number,
): number {
  const places = [...barrels.keys()]
    .filter((slot) => barrels[slot] && layerOf(slot) === layer)
    .map(placeOf);
  if (places.length === 0) return 0;
  const { radius } = stackSizes.barrel;
  return side > 0 ? Math.max(...places) + radius : Math.min(...places) - radius;
}

/** Both halves swing down into the gap and slide off. */
function snap(board: Seat, breaksAt: number): [left: Fall, right: Fall] {
  const swing = (side: number): Fall => ({
    flightAt: (seconds) => seconds - 0.35,
    placeAt(seconds) {
      const turn = Math.min(1.25, 5.5 * seconds ** 1.6);
      const flight = Math.max(0, seconds - 0.35);
      const start = moveAlong(board, breaksAt);
      return {
        x: start.x - side * 0.25 * flight,
        y: start.y - 0.8 * Math.sin(turn) * Math.min(1, turn) - 7 * flight ** 2,
        angle: board.angle - side * turn,
      };
    },
  });
  return [swing(-1), swing(1)];
}

export const secondsSince = (step: number, since: number) =>
  (step - since) / stepsPerSecond;

/** Where the hands of whoever pulls are, so that the rope begins there. */
export function findGrip(position: number): { x: number; y: number } {
  return { x: sideOf(position) * (rules.distance - 0.7), y: 0.88 };
}
