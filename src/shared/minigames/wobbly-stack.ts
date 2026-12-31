// Wackelstapel: a stack of barrels stands between two figures. They take turns
// and pull out one barrel each, and whoever makes it fall gives the other one a
// point. Then the next stack comes. Two points win.
//
// Nothing here depends on luck or on the moment: `barrel-stack.ts` says for every
// barrel whether it holds, and both see that all the time. The stack only falls
// because of a pull. So the point of the game is to count, and to leave the other
// one nothing but barrels that make it fall. Whatever sways is only for the show.

import {
  idle,
  round,
  stepsPerSecond,
  type Hand,
  type Input,
  type Pawn,
} from "../movement.ts";
import { drawFrom, drawInteger, type Random } from "../random.ts";
import {
  columnCount,
  countSpares,
  createBarrels,
  findFailure,
  layerCount,
  layerOf,
  listSafeSlots,
  listSlots,
  takeBarrel,
  type Barrels,
} from "./barrel-stack.ts";
import { duelPace, findLeader, type Pair, rankPair } from "./duel.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules, times are in steps. */
export const wobblyStack = {
  /** So many stacks have to fall because of the other one. */
  pointsToWin: 2,
  /**
   * Whoever has not pulled by then pulls whatever they point at. By the number of
   * the stack, because everybody still looks for the keys during the first one.
   */
  turnSteps: [6 * stepsPerSecond, 5 * stepsPerSecond, 4 * stepsPerSecond],
  /**
   * Whoever has let the time run out gets less of it until they pull something
   * themselves. Nobody has to wait for somebody who has gone to the kitchen.
   */
  dawdlerSteps: 2 * stepsPerSecond,
  /** Once nothing holds anymore, there is not much left to think about. */
  hopelessSteps: 3 * stepsPerSecond,
  /** Until the barrel is out. */
  pullSteps: 8,
  /** Everybody holds their breath until the next one has a turn. */
  breathSteps: 15,
  /** Until the next stack stands there. */
  arrivalSteps: 1.1 * stepsPerSecond,
  /**
   * Somebody has already helped themselves. So many barrels can still be pulled at
   * most until nothing holds anymore: enough to count, and too few to fall asleep.
   */
  startSpares: { fewest: 4, most: 5 },
  /** From a fall until the next stack is pushed in. */
  fallSteps: duelPace.breakSteps - 0.6 * stepsPerSecond,
  /** From the last fall to the ranking. */
  finaleSteps: duelPace.finaleSteps,
  /** From the middle of the stack to each of the two, in meters. */
  distance: 2.7,
} as const;

/** For the first stack, the second one, and all others. */
function byRound<Item>(items: readonly Item[], round: number): Item {
  const item = items[round] ?? items.at(-1);
  if (item === undefined) throw new Error("There is nothing for any round");
  return item;
}

/** For so long, a page waits for the news of its own pull. */
export const pullLock = 30;

export interface Pull {
  readonly step: number;
  readonly slot: number;
  /** Whether time was up. */
  readonly isForced?: true;
}

/** How a stack looks like before anybody has touched it. */
export interface StackPlan {
  /** The slots without a barrel at the beginning. */
  readonly missing: readonly number[];
  /** Who has the first turn, by the position of the pawn. */
  readonly beginner: number;
}

/** What pages have to know. Everything else follows from it. */
export interface WobblyStackDetails {
  /** One for every point that can be won. */
  readonly stacks: readonly StackPlan[];
  /** Of all stacks, one after the other. */
  readonly pulls: readonly Pull[];
}

/** How a stack ended. Everything above the layer comes down. */
export interface StackCollapse {
  readonly layer: number;
  /** To which side it falls, -1 for the left one. */
  readonly side: number;
  /** Whether there was nothing left in that layer. */
  readonly isEmpty: boolean;
}

/** The duel after one step. */
export interface Situation {
  /** While it falls, these are still all that were there. */
  readonly barrels: Barrels;
  readonly phase:
    | "CHOOSING"
    /** The barrel is on its way out, */
    | "PULLING"
    /** and now everybody looks up. */
    | "BREATHING"
    /** The next stack is being pushed in. */
    | "ARRIVING"
    | "FALLEN";
  /** The step in which the phase began. */
  readonly since: number;
  /** Whose turn it is. */
  readonly turn: number;
  /** Which stack it is. The first one has the number 0. */
  readonly round: number;
  readonly score: Pair<number>;
  /** Of this stack. */
  readonly pullCount: number;
  /** Who pulled last from this stack, what, and when it was out. */
  readonly pulled?: {
    readonly by: number;
    readonly slot: number;
    readonly outAt: number;
  };
  readonly collapse?: StackCollapse;
  /** Whether each of the two has let the time run out in their last turn. */
  readonly dawdlers: Pair<boolean>;
}

/**
 * The whole duel at any step. Server and pages play it with the same numbers, so
 * the pulls are enough to know everything else.
 */
export class Course {
  readonly pulls: Pull[] = [];
  readonly #stacks: readonly StackPlan[];
  readonly #situations: Situation[];

  constructor({ stacks, pulls }: WobblyStackDetails) {
    this.#stacks = stacks;
    // The first one has already stood there during the explanation.
    const first = this.#openRound(0, 0, [0, 0], [false, false]);
    this.#situations = [{ ...first, phase: "CHOOSING" }];
    this.learn(pulls);
  }

  #openRound(
    round: number,
    since: number,
    score: Pair<number>,
    dawdlers: Pair<boolean>,
  ): Situation {
    const { missing, beginner } = this.#stacks[round] ?? {
      missing: [],
      beginner: round % 2,
    };
    return {
      barrels: createBarrels(missing),
      phase: "ARRIVING",
      since,
      turn: beginner,
      round,
      score,
      pullCount: 0,
      dawdlers,
    };
  }

  at(step: number): Situation {
    for (let next = this.#situations.length; next <= step; next++) {
      const before = this.#situations[next - 1];
      if (!before) throw new Error("The course has no beginning");
      const pull = this.pulls.find((one) => one.step === next);
      this.#situations.push(this.#advance(before, next, pull));
    }
    const situation = this.#situations[Math.max(0, step)];
    if (!situation) throw new Error(`There is no step ${step}`);
    return situation;
  }

  /** Lets one step pass, also from one stack to the next one. */
  #advance(before: Situation, step: number, pull?: Pull): Situation {
    const { phase, since, round, score, dawdlers } = before;
    if (phase === "FALLEN" && !isDecided(score)) {
      const isDue = step - since >= wobblyStack.fallSteps;
      if (isDue) return this.#openRound(round + 1, step, score, dawdlers);
    }
    return advanceSituation(before, step, pull);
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

/** Whether somebody has enough points. */
export function isDecided(score: Pair<number>): boolean {
  return Math.max(...score) >= wobblyStack.pointsToWin;
}

/** Whether whoever has the turn can only make it fall. */
export function isHopeless({ barrels }: Pick<Situation, "barrels">): boolean {
  return listSafeSlots(barrels).length === 0;
}

/** How long a turn may take. */
export function findTurnSteps(
  situation: Pick<Situation, "round" | "barrels" | "turn" | "dawdlers">,
): number {
  const { turnSteps, dawdlerSteps, hopelessSteps } = wobblyStack;
  if (situation.dawdlers[situation.turn === 0 ? 0 : 1]) return dawdlerSteps;
  if (isHopeless(situation)) return hopelessSteps;
  return byRound(turnSteps, situation.round);
}

/** Lets one step pass. */
function advanceSituation(
  before: Situation,
  step: number,
  pull?: Pull,
): Situation {
  const { phase, turn, pulled } = before;
  const elapsed = step - before.since;
  const begin = (next: Situation["phase"]) => ({
    ...before,
    phase: next,
    since: step,
  });
  if (phase === "CHOOSING" && pull) {
    const outAt = step + wobblyStack.pullSteps;
    const isForced = pull.isForced ?? false;
    const [first, second] = before.dawdlers;
    return {
      ...begin("PULLING"),
      pulled: { by: turn, slot: pull.slot, outAt },
      pullCount: before.pullCount + 1,
      dawdlers: turn === 0 ? [isForced, second] : [first, isForced],
    };
  }
  if (phase === "PULLING" && pulled && elapsed >= wobblyStack.pullSteps) {
    const barrels = takeBarrel(before.barrels, pulled.slot);
    const collapse = findCollapse(barrels, turn);
    if (!collapse) return { ...begin("BREATHING"), barrels };
    const [first, second] = before.score;
    return {
      ...begin("FALLEN"),
      barrels,
      collapse,
      score: turn === 1 ? [first + 1, second] : [first, second + 1],
    };
  }
  if (phase === "BREATHING" && elapsed >= wobblyStack.breathSteps) {
    return { ...begin("CHOOSING"), turn: 1 - turn };
  }
  if (phase === "ARRIVING" && elapsed >= wobblyStack.arrivalSteps) {
    return begin("CHOOSING");
  }
  return before;
}

/** What comes down once these barrels are left, and to which side. */
export function findCollapse(
  barrels: Barrels,
  puller: number,
): StackCollapse | undefined {
  const failure = findFailure(barrels);
  if (!failure) return undefined;
  const { layer, side } = failure;
  // With nothing left below it, it follows the last barrel to whoever took it.
  return { layer, side: side || sideOf(puller), isEmpty: side === 0 };
}

/** The first one stands on the left. */
export function sideOf(position: number): number {
  return position === 0 ? -1 : 1;
}

/** Every key has a bit of its own in `Hand.heldKeys`. */
const keyBits = { left: 1, right: 2, up: 4, down: 8, pull: 16 } as const;

/**
 * At first, both point at the barrel that is closest to them at the top. If that
 * one would make the stack fall, it is the next one that does not.
 */
function createHand(position: number, barrels: Barrels): Hand {
  const slot = (layerCount - 1) * columnCount + position * (columnCount - 1);
  return { slot: findSafeHold(barrels, slot), heldKeys: 0 };
}

export function handOf({ hand }: Pawn, position: number): Hand {
  return hand ?? createHand(position, createBarrels([]));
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
  barrels: Barrels,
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
function findHold(barrels: Barrels, slot: number): number {
  if (barrels[slot]) return slot;
  const slots = listSlots(barrels, layerOf(slot));
  if (slots.length > 0) return findClosest(slots, slot);
  const above = findNextSlot(barrels, slot, "up");
  return barrels[above] ? above : findNextSlot(barrels, slot, "down");
}

/** How many keys it takes from one barrel to another. */
export function countKeys(from: number, to: number): number {
  const rows = Math.abs(layerOf(from) - layerOf(to));
  return rows + Math.abs((from % columnCount) - (to % columnCount));
}

/** Points at the closest barrel that holds, or at any one if none does. */
function findSafeHold(barrels: Barrels, slot: number): number {
  const [closest] = listSafeSlots(barrels).toSorted(
    (one, other) => countKeys(slot, one) - countKeys(slot, other),
  );
  return closest ?? findHold(barrels, slot);
}

/** Moves the hand of one figure. Its feet never move. */
export function moveHand(
  course: Course,
  position: number,
  pawn: Pawn,
  input: Input,
  step: number,
): Pawn {
  const { barrels, phase, since, turn } = course.at(step);
  const isOnTurn = phase === "CHOOSING" && turn === position;
  let { slot, heldKeys } = handOf(pawn, position);
  let lock = isOnTurn ? Math.max(0, pawn.staggerSteps - 1) : 0;
  const isFree = () => lock === 0;
  if (phase === "ARRIVING") ({ slot } = createHand(position, barrels));
  // Nobody shall lose because of what was under their hand when it began.
  const hasJustBegun = isOnTurn && since === step;
  if (hasJustBegun) slot = findSafeHold(barrels, slot);
  else if (isFree()) slot = findHold(barrels, slot);
  // Whatever arrives late still counts, or the wrong barrel would be pulled.
  for (const one of [...(input.missed ?? []), input]) {
    const keys = readKeys(one);
    const fresh = keys & ~heldKeys;
    heldKeys = keys;
    if (!isFree()) continue;
    for (const direction of ["left", "right", "up", "down"] as const) {
      if (fresh & keyBits[direction]) {
        slot = findNextSlot(barrels, slot, direction);
      }
    }
    // Until the news of the pull are there, nobody may pull once more.
    if (isOnTurn && fresh & keyBits.pull) lock = pullLock;
  }
  return { ...pawn, staggerSteps: lock, hand: { slot, heldKeys } };
}

/** Both next to a stack that nobody has touched yet. */
export function createDuelists(barrels = createBarrels([])): Pawn[] {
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
    hand: createHand(position, barrels),
  }));
}

export function createWobblyStackRules({
  random,
}: MinigameStart): MinigameRules & { course: Course } {
  const first = drawInteger(random, 0, 1);
  const stacks = Array.from(
    { length: 2 * wobblyStack.pointsToWin - 1 },
    (_, round): StackPlan => ({
      missing: drawMissing(random),
      // Everybody begins once, and nobody knows who begins with the last one.
      beginner: round < 2 ? Math.abs(first - round) : drawInteger(random, 0, 1),
    }),
  );
  const course = new Course({ stacks, pulls: [] });
  let now = 0;

  return {
    course,
    pawns: createDuelists(course.at(0).barrels),
    get details(): WobblyStackDetails {
      // A copy, or nobody would notice that something was added.
      return { stacks, pulls: [...course.pulls] };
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
        const { slot } = hand
          ? handOf(hand, turn)
          : createHand(turn, situation.barrels);
        course.pull({ step, slot, isForced: true });
      }
      return moved;
    },
    get isOver() {
      const { score, since } = course.at(now);
      return isDecided(score) && now - since >= wobblyStack.finaleSteps;
    },
    rank() {
      const { score, turn } = course.at(now);
      // Nobody plays for so long. If they do, whoever has to pull now has lost.
      return rankPair(findLeader(score) ?? (turn === 0 ? 1 : 0));
    },
  };
}

/**
 * Which barrels are gone from the start: any that somebody could have pulled.
 *
 * Whoever begins can always win, if they count better than the other one. For that,
 * the layers with two spare barrels, or those with one, must not come in pairs:
 * then the other one could answer every pull with the same one next to it.
 */
function drawMissing(random: Random): number[] {
  const { fewest, most } = wobblyStack.startSpares;
  for (;;) {
    const goal = drawInteger(random, fewest, most);
    const missing: number[] = [];
    let spares = layers.map(() => 2);
    while (sumOf(spares) > goal) {
      const barrels = createBarrels(missing);
      missing.push(drawFrom(random, listSafeSlots(barrels)));
      const left = createBarrels(missing);
      spares = layers.map((layer) => countSpares(left, layer));
    }
    const isPaired = [1, 2].every(
      (count) => spares.filter((one) => one === count).length % 2 === 0,
    );
    if (sumOf(spares) === goal && !isPaired) return missing;
  }
}

const layers = Array.from({ length: layerCount }, (_, layer) => layer);

function sumOf(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}
