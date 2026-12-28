// Tresorknacker: two safes, two dials. Somewhere on each of them, the lock
// catches. Whoever stops there often enough first gets what is inside.

import {
  createPawn,
  round,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawInteger, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/**
 * Every number of the rules. A dial has 100 marks, so its places and speeds are
 * counted in those. Times are in steps.
 */
export const safeCracker = {
  marks: 100,
  /** So many bolts hold each door. */
  boltCount: 3,
  /** In marks per second. A tap moves the dial by about one mark. */
  topSpeed: 46,
  /** Until a dial is that fast. */
  spinUpSteps: 7,
  /** Closer than this, the needle shows that something is there. */
  noticeable: 7,
  /** Closer than this, the bolt catches. */
  catchReach: 1.7,
  /** So long the dial has to stand still there. */
  holdSteps: 9,
  /** Pages have to know a place shortly before their dial gets there. */
  tellReach: 14,
  /** The next place is never right next to the last one. */
  smallestJump: 22,
  /** From then on, whoever has more bolts open wins. */
  longestSteps: 28 * stepsPerSecond,
} as const;

const { marks, topSpeed, spinUpSteps } = safeCracker;

/** Where both of them stand: next to their safe, on its outer side. */
export const crackerX = 3.55;

/** What everybody can see. Nothing in here says where a lock catches. */
export interface SafeCrackerDetails {
  /** How many bolts everybody has opened, and when the last one sprang. */
  opened: readonly { readonly count: number; readonly at: number }[];
}

/**
 * What only the player knows who turns this dial.
 *
 * The place is in here as soon as the dial is close to it, a third of a second
 * at full speed before the needle begins to tremble. Otherwise it would tremble
 * later the slower a connection is, at a place where nothing is. What nobody can
 * prevent: a page that was changed can stop the dial by itself. But it has to
 * find the place first, just like everybody else, and a place that was not
 * passed yet is only known to the server.
 */
export interface SafeCrackerSecrets {
  /** By the position of the pawn. */
  readonly position: number;
  /** Counted like `readDial`, so it may be several turns away from 0. */
  readonly catchesAt?: number;
}

export interface SafeCrackerRules extends MinigameRules {
  readonly details: SafeCrackerDetails;
  privateDetailsFor(position: number): SafeCrackerSecrets;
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

/** How strongly the needle trembles, from 0, not at all, to 1, right there. */
export function findTremble(dial: number, catchesAt: number): number {
  const distance = Math.abs(dial - catchesAt);
  return Math.max(0, 1 - distance / safeCracker.noticeable);
}

export function isCaught(dial: number, catchesAt: number): boolean {
  return Math.abs(dial - catchesAt) <= safeCracker.catchReach;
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
  let opened = [
    { count: 0, at: 0 },
    { count: 0, at: 0 },
  ];
  let isOver = false;

  /** The same place comes back with every turn. This is the closest one. */
  function findNearest(position: number): number {
    const dial = dials[position] ?? 0;
    const place = places[position] ?? 0;
    return place + marks * Math.round((dial - place) / marks);
  }

  function listen(position: number, pawn: Pawn, step: number): void {
    const isStill = readSpin(pawn) === 0;
    const isHolding =
      isStill && isCaught(readDial(pawn), findNearest(position));
    const held = isHolding ? (heldSteps[position] ?? 0) + 1 : 0;
    heldSteps[position] = held;
    if (held < holdSteps) return;
    heldSteps[position] = 0;
    places[position] = drawPlace(random, places[position] ?? 0);
    opened = opened.map((lock, index) =>
      index === position ? { count: lock.count + 1, at: step } : lock,
    );
  }

  return {
    pawns: createCrackers(),
    get details(): SafeCrackerDetails {
      return { opened };
    },
    privateDetailsFor(position: number): SafeCrackerSecrets {
      const catchesAt = findNearest(position);
      const distance = Math.abs((dials[position] ?? 0) - catchesAt);
      const isClose = distance <= tellReach && !isOver;
      return { position, ...(isClose && { catchesAt }) };
    },
    step: (pawns, inputs, step) => {
      const moved = turnDials(pawns, isOver ? [] : inputs, step);
      dials = moved.map(readDial);
      if (isOver) return moved;
      moved.forEach((pawn, position) => listen(position, pawn, step));
      const isOpen = opened.some(({ count }) => count === boltCount);
      isOver = isOpen || step >= longestSteps;
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const [left, right] = opened as [Lock, Lock];
      if (left.count !== right.count) {
        return left.count > right.count ? [[0], [1]] : [[1], [0]];
      }
      // Whoever was as far earlier has had to wait for the other one.
      if (left.at === right.at) return [[0, 1]];
      return left.at < right.at ? [[0], [1]] : [[1], [0]];
    },
  };
}

type Lock = SafeCrackerDetails["opened"][number];

/** Far enough from the last one that everybody has to search again. */
function drawPlace(random: Random, last: number): number {
  const { smallestJump } = safeCracker;
  const jump = drawInteger(random, smallestJump, marks - smallestJump);
  return (last + jump) % marks;
}
