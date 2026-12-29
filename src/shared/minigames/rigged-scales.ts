// Falsche Waage: everybody fills a scale of their own by holding a key, and has
// to let go when it carries the wanted weight. Everybody reads what their scale
// shows. After the first round, a stone or a balloon hangs on it, and it lies by
// what is written on that. So the flag that says when to let go is somewhere else
// than the wanted weight. Whoever is closest gets the point.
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
  /** To read what is wanted, and what is wrong with the scales. */
  announcement: 2.4 * stepsPerSecond,
  /** The same with a stone or a balloon, which takes longer to understand. */
  riggedAnnouncement: 3.8 * stepsPerSecond,
  /** After that, nothing comes out anymore. */
  opening: 7 * stepsPerSecond,
  /** Long enough to read what everybody has on their scale. */
  reveal: 3.3 * stepsPerSecond,
  /** Between the last one who lets go and the truth. */
  settling: 10,
  /** Nobody can fill by accident: a short tap does not count. */
  shortestHold: 5,
  /** Only whole hundreds, because everybody has to add up in their head. */
  targets: { least: 800, most: 1400, step: 100 },
  faults: { least: 200, most: 400, step: 100 },
  /** With so much more than the target, a scale tips over. */
  collapse: 1.4,
  /** The largest weight a dial can show. */
  fullDial: 2000,
  /** Between two of them. */
  distance: 1.95,
} as const;

/** Every kind of goods runs out in its own way. */
export const goodsKinds = ["SAND", "FISH", "SCREWS"] as const;
export type GoodsKind = (typeof goodsKinds)[number];

/** What is wrong with the scales. Everybody can see it, and by how much. */
export type Fault =
  | { kind: "NONE" }
  /** Something heavy hangs on them, so they show too much. */
  | { kind: "STONE"; grams: number }
  /** Something pulls them up, so they show too little. */
  | { kind: "BALLOON"; grams: number };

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
      return 10 * steps;
    case "FISH": {
      // One after the other, and they are not equally fat.
      const count = Math.floor(steps / 5);
      let grams = 0;
      for (let fish = 0; fish < count; fish++) grams += fishWeight(fish);
      return grams;
    }
    case "SCREWS":
      // First they get jammed, then they all come at once.
      return Math.round(2 * steps + 0.08 * steps ** 2);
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

/** The last step before anybody can fill anything. */
export function findOpening({ from, fault }: ScalesRound): number {
  const { announcement, riggedAnnouncement } = riggedScales;
  return from + (fault.kind === "NONE" ? announcement : riggedAnnouncement);
}

export function isOpen(round: ScalesRound, step: number): boolean {
  const opensAt = findOpening(round);
  const closesAt = opensAt + riggedScales.opening;
  return step > opensAt && step <= closesAt && !round.endsAt;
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

/** What a scale shows. With a balloon, that can be less than nothing. */
export function readPointer(pawn: Pawn, round: ScalesRound): number {
  return distort(weigh(round.goods, countHeld(pawn)), round.fault);
}

export function distort(grams: number, fault: Fault): number {
  switch (fault.kind) {
    case "NONE":
      return grams;
    case "STONE":
      return grams + fault.grams;
    case "BALLOON":
      return grams - fault.grams;
  }
}

/** Whether everybody may know what is really on the scales. */
export function isRevealed({ endsAt }: ScalesRound, seenStep: number): boolean {
  return endsAt !== undefined && seenStep >= endsAt;
}

/** How far away a weight is. Too much is as bad as too little. */
export function findError(weight: number | undefined, target: number): number {
  return weight === undefined ? Infinity : Math.abs(weight - target);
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

/** @param plans Only for whoever wants to know what comes, such as an example. */
export function createRiggedScalesRules(
  { figureCount, random }: MinigameStart,
  plans: readonly ScalesRound[] = planRounds(random),
): MinigameRules & { readonly details: RiggedScalesDetails } {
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
        const isDone = moved.every(
          (pawn) => countResting(pawn) > riggedScales.settling,
        );
        const isClosed = step > findOpening(round) && !isOpen(round, step);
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

/** The first round has honest scales, so that everybody learns to fill them. */
function planRounds(random: Random): ScalesRound[] {
  const { roundCount, targets, faults } = riggedScales;
  const drawStep = ({ least, most, step }: typeof targets | typeof faults) =>
    least + step * drawInteger(random, 0, Math.round((most - least) / step));
  const kinds = shuffle(random, ["STONE", "BALLOON"] as const);
  const goods = shuffle(random, goodsKinds);
  return Array.from({ length: roundCount }, (_, round) => {
    const kind = kinds[(round - 1) % kinds.length] ?? "STONE";
    return {
      from: 0,
      target: drawStep(targets),
      // Sand runs evenly, so it is the easiest one to begin with.
      goods: round === 0 ? "SAND" : (goods[round % goods.length] ?? "SAND"),
      fault: round === 0 ? { kind: "NONE" } : { kind, grams: drawStep(faults) },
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
