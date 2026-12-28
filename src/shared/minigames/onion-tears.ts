// Zwiebeltränen: an onion is cut between two who stare at each other. Every slice
// burns, and the knife gets faster. Whoever closes the eyes first loses a tissue,
// and whoever waits until the tears come loses two. Both only have two.
//
// Whoever pulls themselves together exactly when the knife comes down, feels much
// less of it, and nobody sees anything. So a calm face means that somebody still
// feels fine, or that they are good at this. How bad it really is, each of them
// only knows about their own eyes.
//
// The knife follows from the number of the step and from what both pages know, so
// a slow connection makes nobody miss a cut.

import { createPawn, stepsPerSecond, type Input } from "../movement.ts";
import type { Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Times are in steps. */
export const onionTears = {
  /** Whoever has none left loses. */
  tissues: 2,
  /** Giving up costs one of them, and crying is worse. */
  closedCost: 1,
  criedCost: 2,
  /** From the beginning of an onion to the first cut. */
  firstCutSteps: 0.7 * stepsPerSecond,
  /** From one cut to the next one, every time a bit less, */
  slowestCutSteps: 0.7 * stepsPerSecond,
  fasterBySteps: 2,
  fastestCutSteps: 0.5 * stepsPerSecond,
  /** and never quite in time, or nobody would have to look. */
  rhythmError: 3,
  /** So far off, somebody still was in time with the knife. */
  toleranceSteps: 3,
  /** How much a slice burns, where 1 is more than anybody can take. */
  burn: { least: 0.06, most: 0.24 },
  /** Every further slice of the same onion burns this much more. */
  sharper: 0.031,
  /** What is left of it for whoever was in time, */
  cleanFactor: 0.74,
  /** and what it is for whoever tried it at the wrong moment. */
  missedFactor: 1.12,
  /** How much of it is still there when the next onion comes. */
  leftover: 0.42,
  /** A face looks up to this much better or worse than it feels. */
  disguise: 0.1,
  /** From each of these on, a face looks one stage worse. */
  stages: [0.3, 0.55, 0.78],
  /** So close, two who give up were equally fast. */
  sharedSteps: 0.1 * stepsPerSecond,
  /** To see who it was, before the next onion comes. */
  showSteps: 1.3 * stepsPerSecond,
  /** The last tears have to fall before the ranking covers them. */
  finaleSteps: 1.1 * stepsPerSecond,
  /** So far from the middle, both stand. */
  homeX: 0.9,
  /** Next to the front of the table, or it would hide the lower faces. */
  homeZ: 0.3,
} as const;

/** From 0, as if nothing was wrong, to 3, about to cry. */
export type Stage = 0 | 1 | 2 | 3;
export type Pair<Item> = readonly [first: Item, second: Item];

/** How an onion ended for somebody. */
export type Ending = "HELD" | "CLOSED" | "CRIED";

/** How somebody took the last slice. */
export type Grip = "NONE" | "CLEAN" | "MISSED";

export interface OnionResult {
  readonly step: number;
  readonly endings: Pair<Ending>;
  /** When the knife came down, and what both faces showed in the end. */
  readonly cuts: readonly number[];
  readonly faces: Pair<Stage>;
}

export interface OnionTearsDetails {
  /** From this step on, the current onion lies between both. */
  readonly opensAt: number;
  /** When the knife comes down, once for every slice so far and the next one. */
  readonly cuts: readonly number[];
  /** What both faces show. That is not always the truth. */
  readonly faces: Pair<Stage>;
  readonly log: readonly OnionResult[];
}

export interface OnionTearsPrivateDetails {
  /** From 0 to 1, where the tears come. */
  readonly burn: number;
  readonly grip: Grip;
}

export interface OnionTearsRules extends MinigameRules {
  readonly details: OnionTearsDetails;
  privateDetailsFor(position: number): OnionTearsPrivateDetails;
}

/** The first one stands on the left, like its card on the page. */
export function createOnionTearsPawns() {
  return [-1, 1].map((side) => ({
    ...createPawn(side * onionTears.homeX, onionTears.homeZ),
    facingX: -side,
    facingZ: 0,
  }));
}

export function closesEyes({ jump }: Input): boolean {
  return jump;
}

export function pullsTogether({ z, shove }: Input): boolean {
  return z > 0 || shove;
}

/** How many tissues both still have after everything up to this step. */
export function countTissues(
  log: readonly OnionResult[],
  seenStep = Infinity,
): Pair<number> {
  const { tissues, closedCost, criedCost } = onionTears;
  const costs = { HELD: 0, CLOSED: closedCost, CRIED: criedCost };
  const over = log.filter(({ step }) => step <= seenStep);
  const countFor = (position: 0 | 1): number =>
    over.reduce<number>(
      (left, { endings }) => left - costs[endings[position]],
      tissues,
    );
  return [Math.max(0, countFor(0)), Math.max(0, countFor(1))];
}

/** How bad somebody looks who feels like this. */
export function findStage(burn: number): Stage {
  const { length } = onionTears.stages.filter((limit) => burn >= limit);
  return Math.min(3, length) as Stage;
}

/** What only one of them knows, and nobody else. */
interface Eyes {
  burn: number;
  grip: Grip;
  /** By how much this face exaggerates, for as long as this onion lasts. */
  disguise: number;
  /** When a key went down for the next slice, if it did. */
  pressedAt: number | undefined;
  isPressing: boolean;
  /** When they were closed, if they were. */
  closedAt: number | undefined;
}

export function createOnionTearsRules({
  figureCount,
  random,
}: MinigameStart): OnionTearsRules {
  if (figureCount !== 2) throw new RangeError("Two figures stare");
  const eyes: Pair<Eyes> = [openEyes(random, 0), openEyes(random, 0)];
  let log: readonly OnionResult[] = [];
  let opensAt = 1;
  let cuts: readonly number[] = [opensAt + onionTears.firstCutSteps];
  /** When the ranking may come, once it is decided. */
  let endsAt = Infinity;
  let isOver = false;

  function listen(own: Eyes, input: Input | undefined, step: number): void {
    const isPressing = input !== undefined && pullsTogether(input);
    // Holding the key down is no way to be in time with anything.
    if (isPressing && !own.isPressing) own.pressedAt ??= step;
    own.isPressing = isPressing;
    // Without a single slice, nobody has shown anything.
    if (cuts.length > 1 && input && closesEyes(input)) own.closedAt ??= step;
  }

  /** Once it is clear who was in time, the slice burns. */
  function burn(cutAt: number): void {
    const { least, most } = onionTears.burn;
    const sharpness = onionTears.sharper * (cuts.length - 1);
    for (const own of eyes) {
      own.grip = findGrip(own.pressedAt, cutAt);
      own.pressedAt = undefined;
      const amount = least + random() * (most - least) + sharpness;
      own.burn += amount * factorOf(own.grip);
    }
  }

  function planNextCut(): void {
    const { slowestCutSteps, fasterBySteps, fastestCutSteps, rhythmError } =
      onionTears;
    const pace = slowestCutSteps - fasterBySteps * (cuts.length - 1);
    const error = Math.round(rhythmError * (2 * random() - 1));
    const gap = Math.max(fastestCutSteps, pace + error);
    cuts = [...cuts, Math.round((cuts.at(-1) ?? 0) + gap)];
  }

  /** Nothing as long as both still hold out. */
  function judge(step: number): Pair<Ending> | undefined {
    const [first, second] = eyes;
    const worst = Math.max(first.burn, second.burn);
    if (worst >= 1) {
      // If it is too much for both, the tears come first where it is worse.
      return [
        first.burn === worst ? "CRIED" : "HELD",
        second.burn === worst ? "CRIED" : "HELD",
      ];
    }
    const [one = Infinity, other = Infinity] = [
      first.closedAt,
      second.closedAt,
    ];
    // Somebody else may have been just as fast.
    if (step < Math.min(one, other) + onionTears.sharedSteps) return undefined;
    return [
      one < Infinity ? "CLOSED" : "HELD",
      other < Infinity ? "CLOSED" : "HELD",
    ];
  }

  function finish(endings: Pair<Ending>, step: number): void {
    const faces: Pair<Stage> = [showFace(eyes[0]), showFace(eyes[1])];
    // The last one of them is only planned, unless it was the one too many.
    log = [
      ...log,
      { step, endings, cuts: cuts.filter((cut) => cut <= step), faces },
    ];
    opensAt = step + onionTears.showSteps;
    cuts = [opensAt + onionTears.firstCutSteps];
    for (const own of eyes) {
      const left = Math.min(1, own.burn) * onionTears.leftover;
      Object.assign(own, openEyes(random, left));
    }
    if (countTissues(log).includes(0)) endsAt = step + onionTears.finaleSteps;
  }

  return {
    pawns: createOnionTearsPawns(),
    get details() {
      return {
        opensAt,
        cuts,
        faces: [showFace(eyes[0]), showFace(eyes[1])] as const,
        log,
      };
    },
    privateDetailsFor(position) {
      const { burn, grip } = position === 0 ? eyes[0] : eyes[1];
      return { burn: Math.round(100 * Math.min(1, burn)) / 100, grip };
    },
    // The pawns never move, or they would tell what somebody is up to.
    step(pawns, inputs, step) {
      if (step >= endsAt) isOver = true;
      if (endsAt < Infinity || step < opensAt) return [...pawns];
      listen(eyes[0], inputs[0], step);
      listen(eyes[1], inputs[1], step);
      const nextCut = cuts.at(-1) ?? Infinity;
      const haveClosed = eyes.some(({ closedAt }) => closedAt !== undefined);
      if (!haveClosed && step === nextCut + onionTears.toleranceSteps) {
        burn(nextCut);
        planNextCut();
      }
      const endings = judge(step);
      if (endings) finish(endings, step);
      return [...pawns];
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const [first, second] = countTissues(log);
      if (first === second) return [[0, 1]];
      return first > second ? [[0], [1]] : [[1], [0]];
    },
  };
}

function openEyes(random: Random, burn: number): Eyes {
  return {
    burn,
    grip: "NONE",
    disguise: onionTears.disguise * (2 * random() - 1),
    pressedAt: undefined,
    isPressing: false,
    closedAt: undefined,
  };
}

function findGrip(pressedAt: number | undefined, cutAt: number): Grip {
  if (pressedAt === undefined) return "NONE";
  const isInTime = Math.abs(pressedAt - cutAt) <= onionTears.toleranceSteps;
  return isInTime ? "CLEAN" : "MISSED";
}

export function factorOf(grip: Grip): number {
  if (grip === "NONE") return 1;
  return grip === "CLEAN" ? onionTears.cleanFactor : onionTears.missedFactor;
}

function showFace({ burn, grip, disguise }: Eyes): Stage {
  if (grip === "CLEAN") return 0;
  // Nobody looks bad before the first slice, however sensitive they are.
  return findStage(burn + (burn > 0 ? disguise : 0));
}
