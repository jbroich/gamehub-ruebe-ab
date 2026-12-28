// Wackelstapel: a stack of barrels stands between two figures. They take turns
// and pull out one barrel each, and whoever pulled last when it falls has lost.
//
// Nobody loses without a mistake: at the beginning of every turn, there is a
// barrel that can be pulled at the right moment. If not, new ones are pushed in.
// What makes it harder is that the stack never comes to rest, and sways further
// with every pull.

import {
  idle,
  round,
  stepsPerSecond,
  type Hand,
  type Input,
  type Pawn,
} from "../movement.ts";
import { drawFrom, drawInteger, type Random } from "../random.ts";
import type { Seat } from "./balance.ts";
import {
  columnCount,
  createStack,
  findFailure,
  findStrain,
  foreseePull,
  foreseeStrain,
  layerCount,
  layerOf,
  listSafeSlots,
  listSlots,
  placeOf,
  settleStack,
  shapeOfStack,
  slotCount,
  takeBarrel,
  type Failure,
  type Stack,
} from "./barrel-stack.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules, times are in steps. */
export const wobblyStack = {
  /** Whoever has not pulled by then pulls whatever they point at. */
  turnSteps: { first: 4.5 * stepsPerSecond, lessPerPull: 15, least: 50 },
  /** Until the barrel is out. */
  pullSteps: 8,
  /** Everybody holds their breath until the next one has a turn, at least. */
  breathSteps: 12,
  /** Until all barrels are back, once none can be pulled anymore. */
  refillSteps: 1.2 * stepsPerSecond,
  /** How far the stack sways at least, in radians. */
  restlessness: { first: 0.12, perPull: 0.05, most: 0.6 },
  /** Somebody has already helped themselves. */
  fewestMissing: 1,
  mostMissing: 2,
  /** It may already lean a bit, but nobody has to begin with a ruin. */
  largestStartStrain: 0.78,
  /** Nor does the first press make it fall. */
  largestFirstStrain: 0.95,
  /** If it still stands after that, nobody has lost. */
  mostPulls: 12,
  /** From the fall to the ranking. */
  fallSteps: 28,
  /** From the middle of the stack to each of the two, in meters. */
  distance: 2.7,
} as const;

/** For so long, a page waits for the news of its own pull. */
export const pullLock = 30;

export interface Pull {
  readonly step: number;
  readonly slot: number;
  /** Whether time was up. */
  readonly isForced?: true;
}

/** What pages have to know. Everything else follows from it. */
export interface WobblyStackDetails {
  /** The slots without a barrel at the beginning. */
  readonly missing: readonly number[];
  /** Who has the first turn, by the position of the pawn. */
  readonly beginner: number;
  readonly pulls: readonly Pull[];
}

/** What fell down, as it was at that moment. */
export interface StackCollapse extends Failure {
  readonly step: number;
  /** The bottoms of everything that fell, by slots and by layers. */
  readonly barrels: readonly { readonly slot: number; readonly seat: Seat }[];
  readonly boards: readonly { readonly layer: number; readonly seat: Seat }[];
  readonly tray: Seat;
}

/** The duel after one step. */
export interface Situation {
  readonly stack: Stack;
  readonly phase:
    | "CHOOSING"
    /** The barrel is on its way out, */
    | "PULLING"
    /** and now everybody looks up. */
    | "BREATHING"
    /** Nothing could be pulled anymore, so all barrels are pushed back in. */
    | "REFILLING"
    | "FALLEN";
  /** The step in which the phase began. */
  readonly since: number;
  /** Whose turn it is. */
  readonly turn: number;
  readonly pullCount: number;
  /** Who pulled last, and what. */
  readonly pulled?: { readonly by: number; readonly slot: number };
  readonly collapse?: StackCollapse;
  /** Which barrels are being pushed in while it is refilled. */
  readonly returned?: readonly number[];
}

/**
 * The whole duel at any step. Server and pages play it with the same numbers, so
 * the pulls are enough to know everything else.
 */
export class Course {
  readonly pulls: Pull[] = [];
  readonly #situations: Situation[];

  constructor({ missing, beginner, pulls }: WobblyStackDetails) {
    this.#situations = [
      {
        stack: {
          ...createStack(missing),
          restlessness: findRestlessness(0),
          // Everything begins with a little push.
          sway: wobblyStack.restlessness.first / 2,
        },
        phase: "CHOOSING",
        since: 0,
        turn: beginner,
        pullCount: 0,
      },
    ];
    this.learn(pulls);
  }

  at(step: number): Situation {
    for (let next = this.#situations.length; next <= step; next++) {
      const before = this.#situations[next - 1];
      if (!before) throw new Error("The course has no beginning");
      const pull = this.pulls.find((one) => one.step === next);
      this.#situations.push(advanceSituation(before, next, pull));
    }
    const situation = this.#situations[Math.max(0, step)];
    if (!situation) throw new Error(`There is no step ${step}`);
    return situation;
  }

  /** The news of it may arrive when that step is already over. */
  pull(pull: Pull): void {
    this.pulls.push(pull);
    this.#situations.length = Math.min(this.#situations.length, pull.step);
  }

  /** What a page hears from the server. */
  learn(pulls: readonly Pull[]): void {
    for (const pull of pulls.slice(this.pulls.length)) this.pull(pull);
  }
}

function findRestlessness(pullCount: number): number {
  const { first, perPull, most } = wobblyStack.restlessness;
  return Math.min(most, first + perPull * pullCount);
}

/** How long a turn may take. The longer a duel lasts, the less time there is. */
export function findTurnSteps({ pullCount }: Situation): number {
  const { first, lessPerPull, least } = wobblyStack.turnSteps;
  return Math.max(least, first - lessPerPull * pullCount);
}

/** What pulling a barrel does to the whole stack from then on. */
function shakeUp(stack: Stack, pullCount: number): Stack {
  return { ...stack, restlessness: findRestlessness(pullCount) };
}

/**
 * What happens if whoever has the turn pulls out this barrel right now: with 1 or
 * more, the stack falls.
 */
export function findRisk(
  { stack, turn, pullCount }: Situation,
  slot: number,
): number {
  // A key that is pressed now counts in the next step.
  let current = shakeUp(settleStack(stack), pullCount + 1);
  for (let step = 0; step < wobblyStack.pullSteps; step++) {
    current = settleStack(current);
  }
  return foreseePull(current, slot, sideOf(turn));
}

/** Lets one step pass. */
function advanceSituation(
  before: Situation,
  step: number,
  pull?: Pull,
): Situation {
  const { phase, turn } = before;
  // Whatever is left lies around, and nobody cares about it anymore.
  if (phase === "FALLEN") return before;
  let situation: Situation = { ...before, stack: settleStack(before.stack) };
  const elapsed = step - situation.since;
  if (phase === "CHOOSING" && pull) {
    const pulled = { by: turn, slot: pull.slot };
    const pullCount = before.pullCount + 1;
    const stack = shakeUp(situation.stack, pullCount);
    const phase = "PULLING";
    situation = { ...situation, stack, phase, since: step, pulled, pullCount };
  } else if (phase === "PULLING" && elapsed >= wobblyStack.pullSteps) {
    const slot = situation.pulled?.slot ?? 0;
    const stack = takeBarrel(situation.stack, slot, sideOf(turn));
    situation = { ...situation, stack, phase: "BREATHING", since: step };
  } else if (phase === "BREATHING" && elapsed >= wobblyStack.breathSteps) {
    // Whatever is about to fall is still the business of whoever has pulled.
    if (foreseeStrain(situation.stack) < 1) {
      situation = passTurn(situation, step);
    }
  } else if (phase === "REFILLING" && elapsed >= wobblyStack.refillSteps) {
    const { returned: _, ...rest } = situation;
    situation = { ...rest, phase: "CHOOSING", since: step };
  }
  const failure = findFailure(situation.stack);
  return failure ? collapse(situation, step, failure) : situation;
}

function passTurn(situation: Situation, step: number): Situation {
  const { stack } = situation;
  const next = { ...situation, since: step, turn: 1 - situation.turn };
  const shaken = shakeUp(stack, situation.pullCount + 1);
  if (listSafeSlots(shaken, sideOf(next.turn)).length > 0) {
    return { ...next, phase: "CHOOSING" };
  }
  const returned = [...stack.barrels.keys()].filter(
    (slot) => !stack.barrels[slot],
  );
  const barrels = stack.barrels.map(() => true);
  return {
    ...next,
    phase: "REFILLING",
    returned,
    stack: { ...stack, barrels },
  };
}

function collapse(
  situation: Situation,
  step: number,
  { layer, side }: Failure,
): Situation {
  const { stack } = situation;
  const { floors, boards, top } = shapeOfStack(stack);
  const fallen = Array.from({ length: slotCount }, (_, slot) => slot).filter(
    (slot) => stack.barrels[slot] && layerOf(slot) > layer,
  );
  const barrels = fallen.map((slot) => {
    const floor = floors[layerOf(slot)] ?? top;
    const x = placeOf(slot);
    // Along the board that the barrel stands on.
    const seat = { ...floor, x: floor.x + x, y: floor.y - x * floor.angle };
    return { slot, seat };
  });
  return {
    ...situation,
    phase: "FALLEN",
    since: step,
    stack: {
      ...stack,
      barrels: stack.barrels.map(
        (isThere, slot) => isThere && layerOf(slot) <= layer,
      ),
      sway: 0,
      swaySpeed: 0,
    },
    collapse: {
      step,
      layer,
      side,
      barrels,
      boards: boards
        .map((seat, index) => ({ layer: index, seat }))
        .slice(layer),
      tray: top,
    },
  };
}

/** The first one stands on the left. */
export function sideOf(position: number): number {
  return position === 0 ? -1 : 1;
}

/** Every key has a bit of its own in `Hand.heldKeys`. */
const keyBits = { left: 1, right: 2, up: 4, down: 8, pull: 16 } as const;
/** At first, both point at the barrel on top that is closest to them. */
function createHand(position: number): Hand {
  const slot = (layerCount - 1) * columnCount + position * (columnCount - 1);
  return { slot, heldKeys: 0 };
}

export function handOf({ hand }: Pawn, position: number): Hand {
  return hand ?? createHand(position);
}

function readKeys({ x, z, jump }: Input): number {
  return (
    (x < -0.5 ? keyBits.left : 0) +
    (x > 0.5 ? keyBits.right : 0) +
    (z < -0.5 ? keyBits.up : 0) +
    (z > 0.5 ? keyBits.down : 0) +
    (jump ? keyBits.pull : 0)
  );
}

/** The barrel in this direction, or the same one if there is none. */
export function findNextSlot(
  barrels: readonly boolean[],
  slot: number,
  direction: "left" | "right" | "up" | "down",
): number {
  const layer = layerOf(slot);
  if (direction === "left" || direction === "right") {
    const slots = listSlots(barrels, layer);
    const next =
      direction === "left"
        ? slots.findLast((other) => other < slot)
        : slots.find((other) => other > slot);
    return next ?? slot;
  }
  const step = direction === "up" ? 1 : -1;
  for (let next = layer + step; next >= 0 && next < layerCount; next += step) {
    const slots = listSlots(barrels, next);
    if (slots.length > 0) return findClosest(slots, slot);
  }
  return slot;
}

/** The one in the most similar column. */
function findClosest(slots: readonly number[], slot: number): number {
  const distanceTo = (other: number) =>
    Math.abs((other % columnCount) - (slot % columnCount));
  return (
    slots.toSorted((one, other) => distanceTo(one) - distanceTo(other))[0] ??
    slot
  );
}

/** Points at a barrel that is still there. */
function findHold(barrels: readonly boolean[], slot: number): number {
  if (barrels[slot]) return slot;
  const slots = listSlots(barrels, layerOf(slot));
  if (slots.length > 0) return findClosest(slots, slot);
  const above = findNextSlot(barrels, slot, "up");
  return barrels[above] ? above : findNextSlot(barrels, slot, "down");
}

/** Moves the hand of one figure. Its feet never move. */
export function moveHand(
  course: Course,
  position: number,
  pawn: Pawn,
  input: Input,
  step: number,
): Pawn {
  const { stack, phase, turn } = course.at(step);
  const isOnTurn = phase === "CHOOSING" && turn === position;
  let { slot, heldKeys } = handOf(pawn, position);
  let lock = isOnTurn ? Math.max(0, pawn.staggerSteps - 1) : 0;
  const isFree = () => lock === 0;
  if (isFree()) slot = findHold(stack.barrels, slot);
  // Whatever arrives late still counts, or the wrong barrel would be pulled.
  for (const one of [...(input.missed ?? []), input]) {
    const keys = readKeys(one);
    const fresh = keys & ~heldKeys;
    heldKeys = keys;
    if (!isFree()) continue;
    for (const direction of ["left", "right", "up", "down"] as const) {
      if (fresh & keyBits[direction]) {
        slot = findNextSlot(stack.barrels, slot, direction);
      }
    }
    // Until the news of the pull are there, nobody may pull once more.
    if (isOnTurn && fresh & keyBits.pull) lock = pullLock;
  }
  return { ...pawn, staggerSteps: lock, hand: { slot, heldKeys } };
}

export function createDuelists(): Pawn[] {
  return [0, 1].map((position) => ({
    x: round(sideOf(position) * wobblyStack.distance),
    y: 0,
    z: 0.35,
    velocityX: 0,
    velocityY: 0,
    velocityZ: 0,
    facingX: -sideOf(position),
    facingZ: 0,
    staggerSteps: 0,
    shoveCoolDownSteps: 0,
    hand: createHand(position),
  }));
}

export function createWobblyStackRules({
  random,
}: MinigameStart): MinigameRules & { course: Course } {
  const missing = drawMissing(random);
  const beginner = drawInteger(random, 0, 1);
  const course = new Course({ missing, beginner, pulls: [] });
  let now = 0;

  return {
    course,
    pawns: createDuelists(),
    get details(): WobblyStackDetails {
      // A copy, or nobody would notice that something was added.
      return { missing, beginner, pulls: [...course.pulls] };
    },
    step: (pawns, inputs, step) => {
      now = step;
      const moved = pawns.map((pawn, position) =>
        moveHand(course, position, pawn, inputs[position] ?? idle, step),
      );
      const situation = course.at(step);
      const { phase, turn, since } = situation;
      if (phase !== "CHOOSING") return moved;
      const hand = moved[turn];
      if (hand?.staggerSteps === pullLock) {
        course.pull({ step, slot: handOf(hand, turn).slot });
        // From here on, the barrel itself says that it is on its way.
        moved[turn] = { ...hand, staggerSteps: 0 };
      } else if (step - since >= findTurnSteps(situation)) {
        const { slot } = hand ? handOf(hand, turn) : createHand(turn);
        course.pull({ step, slot, isForced: true });
      }
      return moved;
    },
    get isOver() {
      const { phase, since, pullCount } = course.at(now);
      if (phase === "CHOOSING" && pullCount >= wobblyStack.mostPulls) {
        return true;
      }
      return phase === "FALLEN" && now - since >= wobblyStack.fallSteps;
    },
    rank() {
      const { phase, pulled } = course.at(now);
      if (phase !== "FALLEN" || !pulled) return [[0, 1]];
      return [[1 - pulled.by], [pulled.by]];
    },
  };
}

/**
 * Which barrels are gone from the start, never two of the same layer. Nobody
 * shall lose with a first press, so the barrels where the hands start are safe.
 */
function drawMissing(random: Random): number[] {
  const { fewestMissing, mostMissing } = wobblyStack;
  const { largestStartStrain, largestFirstStrain } = wobblyStack;
  for (;;) {
    const count = drawInteger(random, fewestMissing, mostMissing);
    let layers = Array.from({ length: layerCount - 1 }, (_, layer) => layer);
    const missing = Array.from({ length: count }, () => {
      const layer = drawFrom(random, layers);
      layers = layers.filter((other) => other !== layer);
      return layer * columnCount + drawInteger(random, 0, columnCount - 1);
    });
    let stack = createStack(missing);
    // It has stood there for a while, so it already leans as far as it will.
    for (let step = 0; step < 60; step++) stack = settleStack(stack);
    const shaken = shakeUp(stack, 1);
    const isHarmless = [0, 1].every((position) => {
      const { slot } = createHand(position);
      return foreseePull(shaken, slot, sideOf(position)) < largestFirstStrain;
    });
    if (findStrain(stack) < largestStartStrain && isHarmless) return missing;
  }
}
