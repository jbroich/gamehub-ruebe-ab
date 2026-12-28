// Falsche Waage: everybody fills a scale of their own by holding a key, and has
// to let go when the weight is right. The pointer lags behind, and in every
// round something else is wrong with the scales. Whoever is closest gets the
// point, and too much is twice as bad as too little.
//
// What counts is how long the key was down. A page counts that in its own steps,
// so a slow connection changes nothing: everybody fills on their own screen
// first. All scales have the same fault in the same round, so luck decides
// nothing either. Targets and faults are only sent when their round begins.

import {
  createPawn,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawFrom, drawInteger, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Weights are in grams, times in steps. */
export const riggedScales = {
  roundCount: 4,
  /** To read the target and see what is wrong with the scales. */
  announcement: 1.7 * stepsPerSecond,
  /** After that, nothing comes out anymore. */
  opening: 5 * stepsPerSecond,
  /** Until all pointers have come to rest and the truth comes out. */
  reveal: 2.3 * stepsPerSecond,
  /** Nobody can fill by accident: a short tap does not count. */
  shortestHold: 5,
  targets: { least: 700, most: 1500, step: 50 },
  /** With so much more than the target, a scale tips over. */
  collapse: 1.3,
  /** Too much is that much worse than too little. */
  excess: 2,
  /** The largest weight a dial can show. */
  fullDial: 2000,
  /** Between two of them. */
  distance: 1.95,
} as const;

/** Every kind of goods runs out in its own way. */
export const goodsKinds = ["SAND", "FISH", "SCREWS"] as const;
export type GoodsKind = (typeof goodsKinds)[number];

/** What is wrong with the scales. Everybody can see it. */
export type Fault =
  /** The pointer only lags, as always. */
  | { kind: "NONE" }
  /** Something heavy hangs on them, so they show too much. */
  | { kind: "STONE"; grams: number }
  /** Something pulls them up, so they show too little. */
  | { kind: "BALLOON"; grams: number }
  /** The pointer sticks and only moves in jumps. */
  | { kind: "GUM"; grams: number };

export interface ScalesRound {
  /** When it is announced. */
  from: number;
  target: number;
  goods: GoodsKind;
  fault: Fault;
  /** When the results are known. Missing until then. */
  endsAt?: number;
}

export interface ScalesResult {
  /** What everybody has on their scale, or nothing if it tipped over. */
  weights: readonly (number | undefined)[];
  /** Whoever was closest. More than one if they were equally close. */
  winners: readonly number[];
}

export interface RiggedScalesDetails {
  figureCount: number;
  /** All rounds so far, never the next one. */
  rounds: readonly ScalesRound[];
  /** Of all rounds that are over, in the same order. */
  results: readonly ScalesResult[];
}

/** So long the pointer is behind, in steps. */
const pointerLag = 9;

export function createScalesPawns(figureCount: number): Pawn[] {
  return Array.from({ length: figureCount }, (_, position) =>
    createPawn((position - (figureCount - 1) / 2) * riggedScales.distance, 0),
  );
}

/** What has run out after holding the key for so many steps. */
export function weigh(goods: GoodsKind, held: number): number {
  const steps = Math.max(0, held);
  switch (goods) {
    case "SAND":
      return 15 * steps;
    case "FISH": {
      // One after the other, and they are not equally fat.
      const count = Math.floor(steps / 3);
      let grams = 0;
      for (let fish = 0; fish < count; fish++) grams += fishWeight(fish);
      return grams;
    }
    case "SCREWS":
      // First they get jammed, then they all come at once.
      return Math.round(3 * steps + 0.21 * steps ** 2);
  }
}

export function fishWeight(fish: number): number {
  return [45, 35, 55, 40, 65, 30, 50][fish % 7] ?? 0;
}

// A pawn never moves in this game. Its counters say what everybody has to know
// about a scale, so pages can run ahead of the server as in every other game.

/** For how many steps the key was down in this round. */
export function countHeld({ heldSteps = 0 }: Pawn): number {
  return heldSteps;
}

/** Since when somebody has let go. 0 as long as they have not. */
export function countResting({ freeSteps = 0 }: Pawn): number {
  return freeSteps;
}

export function isFilling(pawn: Pawn): boolean {
  return countHeld(pawn) > 0 && countResting(pawn) === 0;
}

/** The round that this step belongs to. */
export function findRound(
  rounds: readonly ScalesRound[],
  step: number,
): ScalesRound | undefined {
  return rounds.findLast(({ from }) => from < step);
}

export function isOpen(round: ScalesRound, step: number): boolean {
  const { announcement, opening } = riggedScales;
  const opensAt = round.from + announcement;
  return step > opensAt && step <= opensAt + opening && !round.endsAt;
}

/** How everybody fills their scale. Pages run it as well. */
export function createScalesMove(
  readRounds: () => readonly ScalesRound[],
): MovePawns {
  return (pawns, inputs, step) => {
    const round = findRound(readRounds(), step);
    return pawns.map((pawn, position) =>
      round ? fill(pawn, inputs[position], round, step) : pawn,
    );
  };
}

function fill(
  pawn: Pawn,
  input: Input | undefined,
  round: ScalesRound,
  step: number,
): Pawn {
  // Everybody begins with an empty scale.
  if (step === round.from + 1) {
    return { ...pawn, heldSteps: 0, freeSteps: 0 };
  }
  const [held, resting] = [countHeld(pawn), countResting(pawn)];
  if (resting > 0) return { ...pawn, freeSteps: resting + 1 };
  const isDown = input !== undefined && (input.jump || input.shove);
  if (isOpen(round, step) && isDown) {
    const limit = round.target * riggedScales.collapse;
    const hasCollapsed = weigh(round.goods, held + 1) > limit;
    return {
      ...pawn,
      heldSteps: held + 1,
      freeSteps: hasCollapsed ? 1 : 0,
    };
  }
  if (held === 0) return pawn;
  const isAccident = held < riggedScales.shortestHold && isOpen(round, step);
  return isAccident ? { ...pawn, heldSteps: 0 } : { ...pawn, freeSteps: 1 };
}

/** What a scale really carries, or undefined if it tipped over. */
export function findWeight(
  pawn: Pawn,
  { goods, target }: ScalesRound,
): number | undefined {
  const grams = weigh(goods, countHeld(pawn));
  return grams > target * riggedScales.collapse ? undefined : grams;
}

/** What the pointer shows, late and wrong. */
export function readPointer(pawn: Pawn, round: ScalesRound): number {
  const [held, resting] = [countHeld(pawn), countResting(pawn)];
  // While somebody holds the key, the pointer shows what was a moment ago.
  const seen = Math.min(held, held - pointerLag + resting);
  const grams = weigh(round.goods, seen);
  return distort(grams, round.fault);
}

export function distort(grams: number, fault: Fault): number {
  switch (fault.kind) {
    case "NONE":
      return grams;
    case "STONE":
      return grams + fault.grams;
    case "BALLOON":
      return Math.max(0, grams - fault.grams);
    case "GUM":
      return Math.floor(grams / fault.grams) * fault.grams;
  }
}

/** How bad a weight is. The smaller, the better. */
export function findError(weight: number | undefined, target: number): number {
  if (weight === undefined) return Infinity;
  const difference = weight - target;
  return difference > 0 ? difference * riggedScales.excess : -difference;
}

/** How often everybody was the closest one. */
export function countPoints(
  results: readonly ScalesResult[],
  figureCount: number,
): number[] {
  return Array.from(
    { length: figureCount },
    (_, position) =>
      results.filter(({ winners }) => winners.includes(position)).length,
  );
}

export function createRiggedScalesRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: RiggedScalesDetails } {
  const plans = planRounds(random);
  let rounds: readonly ScalesRound[] = plans.slice(0, 1);
  let results: readonly ScalesResult[] = [];
  /** What everybody has missed the targets by so far, to break ties. */
  const errors = Array.from({ length: figureCount }, () => 0);
  let isOver = false;
  const move = createScalesMove(() => rounds);

  function finish(pawns: readonly Pawn[], round: ScalesRound, step: number) {
    const weights = pawns.map((pawn) => findWeight(pawn, round));
    const misses = weights.map((weight) => findError(weight, round.target));
    const best = Math.min(...misses);
    misses.forEach((miss, position) => {
      const worst = round.target;
      errors[position] = (errors[position] ?? 0) + Math.min(worst, miss);
    });
    // Nobody wins with an empty scale, or with one that lies on the floor.
    const isWorthIt = best < round.target;
    const winners = isWorthIt
      ? [...misses.keys()].filter((position) => misses[position] === best)
      : [];
    results = [...results, { weights, winners }];
    rounds = [...rounds.slice(0, -1), { ...round, endsAt: step }];
  }

  return {
    pawns: createScalesPawns(figureCount),
    get details() {
      return { figureCount, rounds, results };
    },
    step(pawns, inputs, step) {
      const moved = move(pawns, inputs, step);
      const round = rounds.at(-1);
      if (!round || isOver) return moved;
      if (round.endsAt === undefined) {
        const isDone = moved.every((pawn) => countResting(pawn) > pointerLag);
        const isClosed =
          step > round.from + riggedScales.announcement && !isOpen(round, step);
        if (isDone || isClosed) finish(moved, round, step);
      } else if (step >= round.endsAt + riggedScales.reveal) {
        const next = plans[rounds.length];
        if (next) rounds = [...rounds, { ...next, from: step }];
        else isOver = true;
      }
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const points = countPoints(results, figureCount);
      const scores = points.map(
        (count, position) => count * 100_000 - (errors[position] ?? 0),
      );
      return [...new Set(scores)]
        .toSorted((one, other) => other - one)
        .map((score) =>
          [...scores.keys()].filter((position) => scores[position] === score),
        );
    },
  };
}

/** The first round only has the slow pointer, so that everybody learns it. */
function planRounds(random: Random): ScalesRound[] {
  const { roundCount, targets } = riggedScales;
  const faults: readonly Fault[] = [
    { kind: "NONE" },
    ...shuffle(random, [
      { kind: "STONE", grams: 100 * drawInteger(random, 2, 4) },
      { kind: "BALLOON", grams: 100 * drawInteger(random, 2, 4) },
      { kind: "GUM", grams: 250 },
    ] satisfies Fault[]),
  ];
  const goods = shuffle(random, goodsKinds);
  return Array.from({ length: roundCount }, (_, round) => {
    const { least, most, step } = targets;
    const count = Math.round((most - least) / step);
    return {
      from: 0,
      target: least + step * drawInteger(random, 0, count),
      goods: goods[round % goods.length] ?? "SAND",
      fault: faults[round] ?? { kind: "NONE" },
    };
  });
}

function shuffle<Item>(random: Random, items: readonly Item[]): Item[] {
  let left = [...items];
  return items.map(() => {
    const drawn = drawFrom(random, left);
    left = left.filter((item) => item !== drawn);
    return drawn;
  });
}
