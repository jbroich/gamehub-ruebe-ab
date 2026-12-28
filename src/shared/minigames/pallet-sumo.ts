// Palettensumo: two figures on a single pallet that lies on a pile in the harbor
// basin. Whoever falls off gets back once, the second bath is the last one. And
// the pallet does not wait forever: its planks break off from the outside, until
// only one can stand on what is left.

import {
  createPawn,
  hasFallen,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawInteger, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters. */
export const palletSumo = {
  /** Falling off for the second time is one bath too many. */
  mostBaths: 2,
  /** Next to each other, from left to right. Odd, because the middle one stays. */
  plankCount: 9,
  plankWidth: 0.9,
  /** Of a plank, from the back to the front. */
  halfLength: 2.35,
  /**
   * What the pile carries in the end. Its diagonal is shorter than two bodies are
   * apart, so there is room for one, and hiding is no way to a draw.
   */
  stumpHalfLength: 0.2,
  /** So far from the middle, both begin. Nobody gets shoved off from there. */
  startX: 1.5,
  /** Time to get at each other before anything breaks. */
  firstBreakStep: 2.5 * stepsPerSecond,
  stepsBetweenBreaks: 26,
  /** So long before it breaks, a plank begins to shake. */
  announcedSteps: 40,
  /** Pages have to know that nothing breaks anymore before it does not. */
  runOutSteps: 12,
  /** The crane drops whoever returns from up there, */
  dropHeight: 3.4,
  /** and so far from the middle, on the side where the other one is not. */
  dropDistance: 1.1,
  /** With fewer planks than that, nobody returns. */
  fewestPlanks: 3,
  /** How far the winner scrambles back onto the pallet in every step. */
  scrambleLength: 0.12,
} as const;

/** From where the next piece breaks off. The last plank loses both of its ends. */
export type PalletSide = "LEFT" | "RIGHT" | "BACK" | "FRONT";

export interface PalletBreak {
  side: PalletSide;
  /** The first step without it. */
  step: number;
}

/** What pages have to know. Everything else follows from the number of the step. */
export interface PalletSumoDetails {
  /**
   * What breaks off, in this order. A new one is only added once it can be seen,
   * so nobody learns from a message where it is safe to stand.
   */
  breaks: readonly PalletBreak[];
  /** How often everybody fell off, by the position of the pawns. */
  baths: readonly number[];
  /** Who will not get back anymore. */
  loser?: number;
}

/** A pawn that has fallen this deep is out of sight. */
const lowestHeight = -20;

/** The pallet and what happens to everybody on it, as far as it is known. */
export class Pallet {
  /** Whatever the server says from now on, this is what counts. */
  details: PalletSumoDetails;

  constructor(details: PalletSumoDetails) {
    this.details = details;
  }

  /** How many pieces are missing on a side. */
  countBroken(side: PalletSide, step: number): number {
    return this.details.breaks.filter(
      (broken) => broken.side === side && broken.step <= step,
    ).length;
  }

  countPlanks(step: number): number {
    return (
      palletSumo.plankCount -
      this.countBroken("LEFT", step) -
      this.countBroken("RIGHT", step)
    );
  }

  /** What is still there to stand on. */
  arenaAt(step: number): Arena & { center: { x: number; z: number } } {
    const { plankWidth, halfLength, stumpHalfLength } = palletSumo;
    const width = this.countPlanks(step) * plankWidth;
    const shift =
      this.countBroken("LEFT", step) - this.countBroken("RIGHT", step);
    const back = this.countBroken("BACK", step) ? stumpHalfLength : halfLength;
    const front = this.countBroken("FRONT", step)
      ? stumpHalfLength
      : halfLength;
    return {
      center: {
        x: round((shift * plankWidth) / 2),
        z: round((front - back) / 2),
      },
      halfWidth: round(width / 2),
      halfDepth: round((front + back) / 2),
      edge: "DROP",
      isRough: true,
    };
  }

  readonly move: MovePawns = (pawns, inputs, step) => {
    const { loser } = this.details;
    const arena = this.arenaAt(step);
    const returned = pawns.map((pawn, position) =>
      pawn.y <= lowestHeight && position !== loser
        ? this.#drop(position, pawns, arena)
        : pawn,
    );
    const moved = movePawns(returned, inputs, arena);
    if (loser === undefined) return moved;
    // Whoever has won must not end like the other one just afterwards.
    return moved.map((pawn, position) =>
      position === loser || hasFallen(returned[position] as Pawn)
        ? pawn
        : scrambleBack(pawn, arena),
    );
  };

  /** The crane fishes them out and lets go above the pallet. */
  #drop(
    position: number,
    pawns: readonly Pawn[],
    { center, halfWidth }: ReturnType<Pallet["arenaAt"]>,
  ): Pawn {
    const other = pawns[1 - position];
    const isLeftFree =
      other && !hasFallen(other) ? other.x > center.x : position === 0;
    const side = isLeftFree ? -1 : 1;
    const { dropDistance, dropHeight } = palletSumo;
    const distance = Math.min(dropDistance, halfWidth / 2);
    const pawn = createPawn(center.x + side * distance, center.z);
    return { ...pawn, ...faceMiddle(side), y: dropHeight };
  }
}

/** Facing each other, the first one on the left like its card on the page. */
export function createPalletSumoPawns(): Pawn[] {
  return [0, 1].map((position) => {
    const side = position === 0 ? -1 : 1;
    return { ...createPawn(side * palletSumo.startX, 0), ...faceMiddle(side) };
  });
}

function faceMiddle(side: number): Pick<Pawn, "facingX" | "facingZ"> {
  return { facingX: -side, facingZ: 0 };
}

export function createPalletSumoRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { pallet: Pallet } {
  if (figureCount !== 2) throw new RangeError("Two figures fit on a pallet");
  const pallet = new Pallet({ breaks: [], baths: [0, 0] });
  const plan = planBreaks(random);
  /** Who holds on if nothing else tells the two apart. */
  const luckyPosition = drawInteger(random, 0, 1);

  /** Tells everybody about the next break as soon as it can be seen. */
  function announceBreak(step: number): void {
    const { breaks } = pallet.details;
    const next = plan[breaks.length];
    if (!next || next.step - palletSumo.announcedSteps > step) return;
    pallet.details = { ...pallet.details, breaks: [...breaks, next] };
  }

  /** Counts the baths of whoever falls in this step, and ends the game. */
  function judge(moved: Pawn[], fallen: readonly number[], step: number): void {
    const baths = pallet.details.baths.map(
      (count, position) => count + (fallen.includes(position) ? 1 : 0),
    );
    pallet.details = { ...pallet.details, baths };
    const canReturn = pallet.countPlanks(step) >= palletSumo.fewestPlanks;
    const losers = fallen.filter(
      (position) =>
        !canReturn || (baths[position] ?? 0) >= palletSumo.mostBaths,
    );
    // If it is over for both in the same step, whoever was further in holds on.
    const winner =
      losers.length > 1 ? findInnermost(moved, luckyPosition) : undefined;
    const loser = losers.find((position) => position !== winner);
    if (loser === undefined) return;
    if (winner !== undefined) {
      const pawn = moved[winner] as Pawn;
      moved[winner] = scrambleBack(pawn, pallet.arenaAt(step));
    }
    const last = step + palletSumo.runOutSteps;
    const breaks = pallet.details.breaks.filter(
      (broken) => broken.step <= last,
    );
    pallet.details = { ...pallet.details, breaks, loser };
  }

  return {
    pallet,
    pawns: createPalletSumoPawns(),
    get details(): PalletSumoDetails {
      return pallet.details;
    },
    step(pawns, inputs, step) {
      const isRunning = pallet.details.loser === undefined;
      if (isRunning) announceBreak(step);
      const moved = pallet.move(pawns, inputs, step);
      const fallen = [0, 1].filter(
        (position) =>
          hasFallen(moved[position] as Pawn) &&
          !hasFallen(pawns[position] as Pawn),
      );
      if (isRunning && fallen.length > 0) judge(moved, fallen, step);
      return moved;
    },
    get isOver() {
      return pallet.details.loser !== undefined;
    },
    rank() {
      const { loser, baths } = pallet.details;
      if (loser !== undefined) return [[1 - loser], [loser]];
      const [first = 0, second = 0] = baths;
      if (first === second) return [[0, 1]];
      return first < second ? [[0], [1]] : [[1], [0]];
    },
  };
}

/**
 * Always one from the left and one from the right, but nobody knows which one
 * comes first. In the end, the middle plank loses its ends the same way.
 */
function planBreaks(random: Random): PalletBreak[] {
  const pairs = (palletSumo.plankCount - 1) / 2;
  const sides: PalletSide[] = [];
  const addPair = (one: PalletSide, other: PalletSide) =>
    sides.push(...(random() < 0.5 ? [one, other] : [other, one]));
  for (let pair = 0; pair < pairs; pair++) addPair("LEFT", "RIGHT");
  addPair("BACK", "FRONT");
  const { firstBreakStep, stepsBetweenBreaks } = palletSumo;
  return sides.map((side, index) => ({
    side,
    step: firstBreakStep + index * stepsBetweenBreaks,
  }));
}

/** The pile is in the middle, and whoever is closer to it can hold on. */
function findInnermost(pawns: readonly Pawn[], luckyPosition: number): number {
  const [first = 0, second = 0] = pawns.map(({ x, z }) =>
    Math.max(Math.abs(x), Math.abs(z)),
  );
  if (first === second) return luckyPosition;
  return first < second ? 0 : 1;
}

/** Runs on the spot above the water for a moment, and gets back somehow. */
function scrambleBack(
  pawn: Pawn,
  { center, halfWidth, halfDepth }: ReturnType<Pallet["arenaAt"]>,
): Pawn {
  const pullIn = (value: number, middle: number, reach: number) => {
    const inside = Math.min(middle + reach, Math.max(middle - reach, value));
    const missing = inside - value;
    const pull = Math.min(Math.abs(missing), palletSumo.scrambleLength);
    return round(value + Math.sign(missing) * pull);
  };
  const x = pullIn(pawn.x, center.x, halfWidth);
  const z = pullIn(pawn.z, center.z, halfDepth);
  return hasFallen(pawn)
    ? { ...pawn, x, z, y: 0, velocityY: 0 }
    : { ...pawn, x, z };
}
