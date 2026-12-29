// Tresorknacker: two safes, two dials. Somewhere on each of them, the lock
// catches. Whoever stops there often enough first gets what is inside. Then the
// next two safes come, with better locks, and two of them win.

import {
  createPawn,
  idle,
  round,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawInteger, type Random } from "../random.ts";
import { duelPace, findLeader, type Pair, rankPair } from "./duel.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/**
 * Every number of the rules. A dial has 100 marks, so its places and speeds are
 * counted in those. Times are in steps.
 */
export const safeCracker = {
  marks: 100,
  /** So many safes somebody has to open before the other one. */
  pointsToWin: 2,
  /** So many bolts hold each door. */
  boltCount: 3,
  /**
   * In marks per second. A tap moves the dial by about one mark. Whoever needs a
   * third of a second to react still stops where the needle trembles.
   */
  topSpeed: 38,
  /** Until a dial is that fast. */
  spinUpSteps: 7,
  /**
   * Closer than this, the needle shows that something is there. By the number of
   * the safe, and the last one is for all others.
   */
  noticeable: [9, 7.5, 6.5],
  /** Closer than this, the bolt catches, also by the number of the safe. */
  catchReach: [2.3, 1.9, 1.6],
  /** So long the dial has to stand still there. */
  holdSteps: 12,
  /** Pages have to know a place shortly before their dial gets there. */
  tellReach: 15,
  /** The next place is never right next to the last one. */
  smallestJump: 22,
  /** After that, whoever has more bolts open gets the point. */
  longestSteps: 17 * stepsPerSecond,
  /** From an open door to the next two safes. */
  breakSteps: duelPace.breakSteps,
  /** From the last open door to the ranking. */
  finaleSteps: duelPace.finaleSteps,
} as const;

const { marks, topSpeed, spinUpSteps } = safeCracker;

/** Where both of them stand: next to their safe, on its outer side. */
export const crackerX = 3.55;

/** The end of a round. */
export interface SafeCrackerWin {
  readonly step: number;
  readonly winner: 0 | 1;
  /**
   * The door is OPEN, or TIME was up and the winner had come further, or both had
   * come equally far, and it was a LOT.
   */
  readonly reason: "OPEN" | "TIME" | "LOT";
}

export interface SafeCrackerDetails {
  /** How many bolts everybody has opened, and when the last one sprang. */
  readonly opened: readonly { readonly count: number; readonly at: number }[];
  /**
   * Where both dials catch, as soon as they are close to it: a quarter of a second
   * at full speed before the needle begins to tremble. Otherwise it would tremble
   * later the slower a connection is, at a place where nothing is. Counted like
   * `readDial`, so it may be several turns away from 0.
   *
   * Everybody may know it of both, and sees both needles tremble. It helps nobody
   * with their own safe. What nobody can prevent: a page that was changed can stop
   * the own dial by itself. But it has to find the place first, just like everybody
   * else, and a place that was not passed yet is only known to the server.
   */
  readonly catches: Pair<number | null>;
  /** Every safe that is done, one after the other. */
  readonly wins: readonly SafeCrackerWin[];
}

/** Everything else is for everybody. */
export interface SafeCrackerSecrets {
  /** By the position of the pawn. */
  readonly position: number;
}

export interface SafeCrackerRules extends MinigameRules {
  readonly details: SafeCrackerDetails;
  privateDetailsFor(position: number): SafeCrackerSecrets;
}

export function countWins(wins: readonly SafeCrackerWin[]): Pair<number> {
  const countFor = (position: number) =>
    wins.filter(({ winner }) => winner === position).length;
  return [countFor(0), countFor(1)];
}

/** The time after a round, in which nobody can turn anything. */
export interface SafeCrackerInterval {
  readonly win: SafeCrackerWin;
  /** Whether there is no other safe. */
  readonly isLast: boolean;
  /** Since the end of the round. */
  readonly stepsPast: number;
}

/** Nothing while both are at work. */
export function findSafeInterval(
  wins: readonly SafeCrackerWin[],
  step: number,
): SafeCrackerInterval | undefined {
  const index = wins.findLastIndex((win) => win.step < step);
  const win = wins[index];
  if (!win) return undefined;
  const stepsPast = step - win.step;
  const score = countWins(wins.slice(0, index + 1));
  const isLast = Math.max(...score) >= safeCracker.pointsToWin;
  if (!isLast && stepsPast > safeCracker.breakSteps) return undefined;
  return { win, isLast, stepsPast };
}

/** How far a dial was turned to the right, in marks. May be several turns. */
export function readDial(pawn: Pawn): number {
  return pawn.dial?.turned ?? 0;
}

/** In marks per second, to the right if positive. */
export function readSpin(pawn: Pawn): number {
  return pawn.dial?.spin ?? 0;
}

export function createCrackers(): Pawn[] {
  return [-1, 1].map((side) => ({
    ...createPawn(side * crackerX, 0),
    // Both look at their safe.
    facingX: -side,
    facingZ: 0,
    dial: { turned: 0, spin: 0 },
  }));
}

/** Turns the dials by one step. Both sides run this, and nobody else is in it. */
export const turnDials: MovePawns = (pawns, inputs) =>
  pawns.map((pawn, position) => {
    const { x }: Pick<Input, "x"> = inputs[position] ?? { x: 0 };
    const before = readSpin(pawn);
    const direction = Math.sign(x);
    // The first moment is slow, so that a tap is a small correction. Without a
    // hand on it, a dial stands still at once.
    const isTurningBack = before * direction < 0;
    const start = isTurningBack ? 0 : Math.abs(before);
    const speed = Math.min(topSpeed, start + topSpeed / spinUpSteps);
    const spin = direction === 0 ? 0 : round(direction * speed);
    return {
      ...pawn,
      dial: { turned: round(readDial(pawn) + spin / stepsPerSecond), spin },
    };
  });

/** For the first safe, the second one, and all others. */
function byRound(values: readonly number[], round: number): number {
  return values[round] ?? values.at(-1) ?? 0;
}

/** How strongly the needle trembles, from 0, not at all, to 1, right there. */
export function findTremble(
  dial: number,
  catchesAt: number,
  round: number,
): number {
  const distance = Math.abs(dial - catchesAt);
  return Math.max(0, 1 - distance / byRound(safeCracker.noticeable, round));
}

export function isCaught(
  dial: number,
  catchesAt: number,
  round: number,
): boolean {
  const reach = byRound(safeCracker.catchReach, round);
  return Math.abs(dial - catchesAt) <= reach;
}

export function createSafeCrackerRules({
  figureCount,
  random,
}: MinigameStart): SafeCrackerRules {
  if (figureCount !== 2) throw new RangeError("There are only two safes");
  const { boltCount, holdSteps, tellReach, longestSteps } = safeCracker;
  /** On the dial, from 0 to 99. */
  const places = [0, 0].map((dial) => drawPlace(random, dial));
  const heldSteps = [0, 0];
  let dials = [0, 0];
  const locked: Lock[] = [
    { count: 0, at: 0 },
    { count: 0, at: 0 },
  ];
  let opened = locked;
  let wins: readonly SafeCrackerWin[] = [];
  /** The last step in which nobody could turn anything. */
  let opensAt = 0;
  let now = 0;

  /** The same place comes back with every turn. This is the closest one. */
  function findNearest(position: number): number {
    const dial = dials[position] ?? 0;
    const place = places[position] ?? 0;
    return place + marks * Math.round((dial - place) / marks);
  }

  function findCatch(position: number): number | null {
    const catchesAt = findNearest(position);
    const distance = Math.abs((dials[position] ?? 0) - catchesAt);
    const isBusy = findSafeInterval(wins, now + 1) === undefined;
    return isBusy && distance <= tellReach ? catchesAt : null;
  }

  function listen(position: number, pawn: Pawn, step: number): void {
    const isStill = readSpin(pawn) === 0;
    const isHolding =
      isStill && isCaught(readDial(pawn), findNearest(position), wins.length);
    const held = isHolding ? (heldSteps[position] ?? 0) + 1 : 0;
    heldSteps[position] = held;
    if (held < holdSteps) return;
    heldSteps[position] = 0;
    places[position] = drawPlace(random, places[position] ?? 0);
    opened = opened.map((lock, index) =>
      index === position ? { count: lock.count + 1, at: step } : lock,
    );
  }

  function judge(step: number): void {
    const isOpen = opened.some(({ count }) => count === boltCount);
    if (!isOpen && step - opensAt < longestSteps) return;
    const leader = findFaster(opened);
    const winner = leader ?? (drawInteger(random, 0, 1) === 0 ? 0 : 1);
    const reason =
      leader === undefined ? "LOT" : isOpen ? "OPEN" : ("TIME" as const);
    wins = [...wins, { step, winner, reason }];
    opensAt = step + safeCracker.breakSteps;
    heldSteps.fill(0);
  }

  return {
    pawns: createCrackers(),
    get details(): SafeCrackerDetails {
      return { opened, catches: [findCatch(0), findCatch(1)], wins };
    },
    privateDetailsFor: (position) => ({ position }),
    step: (pawns, inputs, step) => {
      now = step;
      const interval = findSafeInterval(wins, step);
      const moved = turnDials(pawns, interval ? [idle, idle] : inputs, step);
      dials = moved.map(readDial);
      if (interval) {
        const { isLast, stepsPast } = interval;
        // The next two safes stand there.
        if (!isLast && stepsPast === safeCracker.breakSteps) opened = locked;
        return moved;
      }
      moved.forEach((pawn, position) => listen(position, pawn, step));
      judge(step);
      return moved;
    },
    get isOver() {
      const { isLast = false, stepsPast = 0 } =
        findSafeInterval(wins, now) ?? {};
      return isLast && stepsPast >= safeCracker.finaleSteps;
    },
    rank() {
      const score = countWins(wins);
      return rankPair(findLeader(score) ?? findFaster(opened));
    },
  };
}

type Lock = SafeCrackerDetails["opened"][number];

/** Who has more bolts open, or had as many earlier. */
function findFaster(opened: readonly Lock[]): 0 | 1 | undefined {
  const [left, right] = opened as [Lock, Lock];
  if (left.count !== right.count) return left.count > right.count ? 0 : 1;
  // Whoever was as far earlier has had to wait for the other one.
  if (left.at === right.at) return undefined;
  return left.at < right.at ? 0 : 1;
}

/** Far enough from the last one that everybody has to search again. */
function drawPlace(random: Random, last: number): number {
  const { smallestJump } = safeCracker;
  const jump = drawInteger(random, smallestJump, marks - smallestJump);
  return (last + jump) % marks;
}
