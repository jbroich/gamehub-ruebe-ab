// Palettensumo: two figures on a single pallet that lies on a pile in the harbor
// basin. Whoever falls off gives the other one a point, and three points win.
// Between two rounds, the crane fishes the wet one out, and the pallet is whole
// again. It does not wait forever, either: its planks break off from the outside,
// until only one can stand on what is left. The first round takes its time.

import {
  createPawn,
  hasFallen,
  idle,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawInteger, type Random } from "../random.ts";
import { duelPace, findLeader, type Pair, rankPair } from "./duel.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters. */
export const palletSumo = {
  /** So often, the other one has to fall off. */
  pointsToWin: 3,
  /** Next to each other, from left to right. Odd, because the middle one stays. */
  plankCount: 9,
  plankWidth: 0.9,
  /** Of a plank, from the back to the front. */
  halfLength: 2.7,
  /**
   * What the pile carries in the end. Its diagonal is shorter than two bodies are
   * apart, so there is room for one, and hiding is no way to a draw.
   */
  stumpHalfLength: 0.2,
  /** So far from the middle, both begin. Nobody gets shoved off from there. */
  startX: 1.5,
  /**
   * Time to get at each other before anything breaks, and from one break to the
   * next one. By the number of the round, and the last ones are for all others.
   */
  breaking: [
    { first: 4.7 * stepsPerSecond, pace: 1.15 * stepsPerSecond },
    { first: 3 * stepsPerSecond, pace: 0.8 * stepsPerSecond },
    { first: 2 * stepsPerSecond, pace: 0.6 * stepsPerSecond },
    { first: 1.5 * stepsPerSecond, pace: 0.5 * stepsPerSecond },
  ],
  /** So long before it breaks, a plank begins to shake. */
  announcedSteps: 40,
  /** Pages have to know that nothing breaks anymore before it does not. */
  runOutSteps: 12,
  /** From a fall to the next round. After it, in steps: */
  breakSteps: duelPace.breakSteps,
  /** the pallet is whole again, and whoever still stands walks to their place, */
  repairSteps: 30,
  /** and the crane drops the other one from up there. */
  dropSteps: 50,
  dropHeight: 3.4,
  /** After the last fall, until the ranking. */
  finaleSteps: duelPace.finaleSteps,
  /** What is left of the speed of whoever slides, after every step. */
  slideBrake: 0.98,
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

/** SHOVED by the other one, or the plank BROKE away, or they went too FAR. */
export type FallReason = "SHOVED" | "BROKE" | "FAR";

/** The end of a round. */
export interface Fall {
  readonly step: number;
  readonly loser: 0 | 1;
  readonly reason: FallReason;
}

/** What pages have to know. Everything else follows from the number of the step. */
export interface PalletSumoDetails {
  /**
   * What breaks off in this round, in this order. A new one is only added once it
   * can be seen, so nobody learns from a message where it is safe to stand.
   */
  breaks: readonly PalletBreak[];
  /** Everything that is decided. */
  falls: readonly Fall[];
}

/** Everybody gets a point for every fall of the other one. */
export function countPoints(falls: readonly Fall[]): Pair<number> {
  const countFor = (loser: number) =>
    falls.filter((fall) => fall.loser === loser).length;
  return [countFor(1), countFor(0)];
}

export function isWon(falls: readonly Fall[]): boolean {
  return Math.max(...countPoints(falls)) >= palletSumo.pointsToWin;
}

/** When the last round has ended, for whoever is not in the middle of one. */
export interface Interval {
  readonly fall: Fall;
  /** Whether there is no other round. */
  readonly isLast: boolean;
  /** Since the fall. */
  readonly stepsPast: number;
}

/** The pallet and what happens to everybody on it, as far as it is known. */
export class Pallet {
  /** Whatever the server says from now on, this is what counts. */
  details: PalletSumoDetails;

  constructor(details: PalletSumoDetails) {
    this.details = details;
  }

  /** Everything that belongs to the pallet that lies there in this step. */
  breaksOf(step: number): readonly PalletBreak[] {
    const { breaks, falls } = this.details;
    const repairedAt = falls.reduce((latest, fall, index) => {
      const at = fall.step + palletSumo.repairSteps;
      const isNew = at <= step && !isWon(falls.slice(0, index + 1));
      return isNew ? at : latest;
    }, -Infinity);
    return breaks.filter((broken) => broken.step > repairedAt);
  }

  /** How many pieces are missing on a side. */
  countBroken(side: PalletSide, step: number): number {
    return this.breaksOf(step).filter(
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

  /** Nothing while both are fighting. */
  findInterval(step: number): Interval | undefined {
    const { falls } = this.details;
    // Whatever a fall changes, it does so from the next step on.
    const index = falls.findLastIndex((fall) => fall.step < step);
    const fall = falls[index];
    if (!fall) return undefined;
    const stepsPast = step - fall.step;
    const isLast = isWon(falls.slice(0, index + 1));
    if (!isLast && stepsPast > palletSumo.breakSteps) return undefined;
    return { fall, isLast, stepsPast };
  }

  readonly move: MovePawns = (pawns, inputs, step) => {
    const arena = this.arenaAt(step);
    const interval = this.findInterval(step);
    if (!interval) return movePawns(pawns, inputs, arena).map(brakeSlide);
    const { fall, isLast, stepsPast } = interval;
    const { dropSteps, repairSteps } = palletSumo;
    const isRepaired = stepsPast >= repairSteps && !isLast;
    const placed = pawns.map((pawn, position) =>
      position === fall.loser && stepsPast === dropSteps && !isLast
        ? { ...createHomePawn(position), y: palletSumo.dropHeight }
        : pawn,
    );
    // Nobody can do anything until the next round begins.
    const wishes = placed.map((pawn, position) => {
      const isWalking = isRepaired && position !== fall.loser;
      return isWalking ? walkHome(pawn, position) : idle;
    });
    return placed.map((before, position) => {
      // One by one, because nobody may be in the way of anybody now.
      const wish = wishes[position] ?? idle;
      const pawn = movePawns([before], [wish], arena)[0] as Pawn;
      const isWet = position === fall.loser && stepsPast < dropSteps;
      if (isWet || (isLast && position === fall.loser)) return pawn;
      // Whoever has got the point must not end like the other one afterwards.
      const isOff = hasFallen(before) && isRepaired;
      const safe = isOff ? pawn : scrambleBack(pawn, arena);
      const { x, z } = createHomePawn(position);
      const isHome = Math.hypot(safe.x - x, safe.z - z) < homeTolerance;
      return isRepaired && isHome
        ? { ...safe, ...faceMiddle(sideOf(position)) }
        : safe;
    });
  };
}

/**
 * Rough wood. Nobody flies off the pallet from its middle by a single shove, so
 * a round is a fight and no accident.
 */
function brakeSlide(pawn: Pawn): Pawn {
  if (pawn.staggerSteps === 0 || hasFallen(pawn)) return pawn;
  const { slideBrake } = palletSumo;
  return {
    ...pawn,
    velocityX: round(pawn.velocityX * slideBrake),
    velocityZ: round(pawn.velocityZ * slideBrake),
  };
}

/** So close, nobody takes another step. */
const homeTolerance = 0.05;

function walkHome(pawn: Pawn, position: number): Input {
  const home = createHomePawn(position);
  // Slower and slower, so that nobody runs past it.
  const wish = (missing: number) =>
    Math.abs(missing) < homeTolerance / 2
      ? 0
      : Math.min(1, Math.max(-1, 2.5 * missing));
  return { ...idle, x: wish(home.x - pawn.x), z: wish(home.z - pawn.z) };
}

/** Facing each other, the first one on the left like its card on the page. */
export function createPalletSumoPawns(): Pawn[] {
  return [0, 1].map(createHomePawn);
}

function createHomePawn(position: number): Pawn {
  const side = sideOf(position);
  return { ...createPawn(side * palletSumo.startX, 0), ...faceMiddle(side) };
}

function sideOf(position: number): number {
  return position === 0 ? -1 : 1;
}

function faceMiddle(side: number): Pick<Pawn, "facingX" | "facingZ"> {
  return { facingX: -side, facingZ: 0 };
}

export function createPalletSumoRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & {
  readonly details: PalletSumoDetails;
  readonly pallet: Pallet;
} {
  if (figureCount !== 2) throw new RangeError("Two figures fit on a pallet");
  const pallet = new Pallet({ breaks: [], falls: [] });
  let plan = planBreaks(random, 0, 0);
  /** Who holds on if nothing else tells the two apart. */
  const luckyPosition = drawInteger(random, 0, 1) === 0 ? 0 : 1;
  /** When somebody was shoved for the last time. */
  const shovedAt = [-Infinity, -Infinity];
  let now = 0;

  /** Tells everybody about the next break as soon as it can be seen. */
  function announceBreak(step: number): void {
    const [next] = plan;
    if (!next || next.step - palletSumo.announcedSteps > step) return;
    plan = plan.slice(1);
    // What is left of the last pallet has gone down long ago.
    const breaks = [...pallet.breaksOf(step), next];
    pallet.details = { ...pallet.details, breaks };
  }

  function findReason(pawn: Pawn, position: number, step: number): FallReason {
    if (step - (shovedAt[position] ?? 0) < blameSteps) return "SHOVED";
    const { center, halfWidth, halfDepth } = pallet.arenaAt(step - breakSteps);
    const wasSafe =
      Math.abs(pawn.x - center.x) <= halfWidth &&
      Math.abs(pawn.z - center.z) <= halfDepth;
    return wasSafe ? "BROKE" : "FAR";
  }

  /** Whoever falls in this step ends the round. */
  function judge(moved: Pawn[], fallen: readonly number[], step: number): void {
    // If it happens to both in the same step, whoever was further in holds on.
    const winner =
      fallen.length > 1
        ? findInnermost(moved, luckyPosition)
        : 1 - (fallen[0] ?? 0);
    const loser = winner === 0 ? 1 : 0;
    const pawn = moved[winner] as Pawn;
    if (hasFallen(pawn)) {
      moved[winner] = scrambleBack(pawn, pallet.arenaAt(step));
    }
    const reason = findReason(moved[loser] as Pawn, loser, step);
    const last = step + palletSumo.runOutSteps;
    const falls = [...pallet.details.falls, { step, loser, reason } as const];
    const breaks = pallet.details.breaks.filter(
      (broken) => broken.step <= last,
    );
    pallet.details = { breaks, falls };
    plan = isWon(falls)
      ? []
      : planBreaks(random, falls.length, step + palletSumo.breakSteps);
  }

  return {
    pallet,
    pawns: createPalletSumoPawns(),
    get details(): PalletSumoDetails {
      return pallet.details;
    },
    step(pawns, inputs, step) {
      now = step;
      const isRunning = pallet.findInterval(step) === undefined;
      if (isRunning) announceBreak(step);
      const moved = pallet.move(pawns, inputs, step);
      moved.forEach(({ shovedBy }, position) => {
        if (shovedBy !== undefined) shovedAt[position] = step;
      });
      const fallen = [0, 1].filter((position) =>
        hasFallen(moved[position] as Pawn),
      );
      if (isRunning && fallen.length > 0) judge(moved, fallen, step);
      return moved;
    },
    get isOver() {
      const { falls } = pallet.details;
      const { step = Infinity } = falls.at(-1) ?? {};
      return isWon(falls) && now >= step + palletSumo.finaleSteps;
    },
    rank() {
      // Only the safety net of all games ends it in between, but not in a draw.
      const leader = findLeader(countPoints(pallet.details.falls));
      return rankPair(leader ?? luckyPosition);
    },
  };
}

/** Whoever falls so soon after a shove did not do it on their own. */
const blameSteps = 24;
/** So long, somebody hangs in the air above a plank that is not there. */
const breakSteps = 4;

/**
 * Always one from the left and one from the right, but nobody knows which one
 * comes first. In the end, the middle plank loses its ends the same way.
 */
function planBreaks(
  random: Random,
  round: number,
  opensAt: number,
): PalletBreak[] {
  const pairs = (palletSumo.plankCount - 1) / 2;
  const sides: PalletSide[] = [];
  const addPair = (one: PalletSide, other: PalletSide) =>
    sides.push(...(random() < 0.5 ? [one, other] : [other, one]));
  for (let pair = 0; pair < pairs; pair++) addPair("LEFT", "RIGHT");
  addPair("BACK", "FRONT");
  const { breaking } = palletSumo;
  const { first, pace } = breaking[Math.min(round, breaking.length - 1)] ?? {
    first: 0,
    pace: 0,
  };
  return sides.map((side, index) => ({
    side,
    step: Math.round(opensAt + first + index * pace),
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
