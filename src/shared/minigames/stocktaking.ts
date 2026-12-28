// Inventur: a few things in a shelf, a shutter, and afterwards one of them is
// gone or something else. Everybody runs to the bay in which it was, and the
// first ones there get the most points.

import {
  createPawn,
  movePawns,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawFrom, drawInteger, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** What lies in the shelf. Nobody asks where it came from. */
export const goods = [
  "RADIO",
  "GNOME",
  "FISH",
  "BOOT",
  "TOASTER",
  "CACTUS",
  "CLOCK",
  "BOTTLES",
  "CANS",
  "JAR",
  "LAMP",
  "SAFE",
  "TEDDY",
  "KETTLE",
] as const;
export type Good = (typeof goods)[number];

/** What can happen while nobody sees it. */
export type Change = "MISSING" | "REPLACED";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const stocktaking = {
  /** The shelf consists of bays next to each other. Each one is an answer. */
  bayCount: 4,
  bayWidth: 2.7,
  /** From the bottom to the top. */
  boardCount: 2,
  halfDepth: 1.7,
  /** With more than four, everybody still fits in front of the same bay. */
  crowdedHalfDepth: 2.15,
  /** The first shutter opens once everybody can see it behind the "Los!". */
  firstOpeningAt: 21,
  /** Until a shutter is up or down. */
  shutterSteps: 7,
  /** Six seconds are enough to say all of it aloud. */
  lookSteps: 180,
  closedSteps: 12,
  answerSteps: 90,
  /**
   * Whoever happens to stand in front of the right bay already counts as if they
   * had needed that long. So nobody is the first one for being lazy.
   */
  thinkingSteps: 45,
  /** Everybody gets to see what it was, and who knew it. */
  solutionSteps: 60,
  /** Before the shelf shows something new. */
  breakSteps: 12,
  /** For whoever was in front of the right bay first, and for all the others. */
  points: [3, 2],
  /**
   * What is going to happen is said before the shutter opens, so everybody knows
   * what to look for.
   */
  rounds: [
    { goodCount: 4, change: "REPLACED", worth: 1 },
    { goodCount: 6, change: "MISSING", worth: 1 },
    { goodCount: 7, change: "REPLACED", worth: 2 },
  ],
} as const satisfies {
  readonly rounds: readonly {
    readonly goodCount: number;
    readonly change: Change;
    readonly worth: number;
  }[];
  readonly [name: string]: unknown;
};

export const { bayCount } = stocktaking;
const { bayWidth, boardCount } = stocktaking;
export const shelfHalfWidth = (bayCount * bayWidth) / 2;
/** One on every board of a bay, so that everything is as large as possible. */
export const placeCount = bayCount * boardCount;

/** What is on every place, bay by bay, and from the bottom to the top. */
export type Shelf = readonly (Good | undefined)[];

export interface StockRound {
  /** Counted from 0. */
  readonly number: number;
  /** In this step, the shutter begins to open for the first time. */
  readonly startsAt: number;
}

/** When everything happens in one round, in steps of the game. */
export function findSchedule({ startsAt }: StockRound) {
  const { shutterSteps, lookSteps, closedSteps, answerSteps } = stocktaking;
  const closesAt = startsAt + shutterSteps + lookSteps;
  const closedAt = closesAt + shutterSteps;
  const reopensAt = closedAt + closedSteps;
  const endsAt = reopensAt + shutterSteps + answerSteps;
  const leavesAt = endsAt + stocktaking.solutionSteps;
  return {
    /** The shutter begins to go down on what everybody has to remember. */
    closesAt,
    closedAt,
    /** The shutter goes up again, and something is different. */
    reopensAt,
    /** From here on, only those count who are in front of the right bay. */
    endsAt,
    /** The solution was visible long enough. */
    leavesAt,
    nextStartsAt: leavesAt + shutterSteps + stocktaking.breakSteps,
  };
}

/** What was different, known as soon as nobody can answer anymore. */
export interface Solution {
  readonly change: Change;
  readonly place: number;
  /** What was there before. */
  readonly before: Good;
  /** What everybody got in this round. */
  readonly points: readonly number[];
}

/**
 * What pages have to know.
 *
 * A shelf is only in here as long as its shutter is not completely down, and the
 * one with the difference only from the moment on in which it goes up. Nothing
 * says what the difference is before the time for an answer is over. What nobody
 * can prevent: whoever changes their page can let it compare both shelves, just
 * like two photos of the screen. It still has to run there on its own feet, and
 * from the same moment on as everybody else.
 */
export interface StocktakingDetails {
  /** Where everybody waits, in the order of the pawns. */
  places: readonly number[];
  round: StockRound;
  /** What everybody has to remember. */
  before?: Shelf;
  /** The same shelf with a difference. */
  after?: Shelf;
  solution?: Solution;
  scores: readonly number[];
}

/** How far the floor in front of the shelf reaches in both directions. */
export function findHalfDepth(figureCount: number): number {
  const { halfDepth, crowdedHalfDepth } = stocktaking;
  return figureCount > 4 ? crowdedHalfDepth : halfDepth;
}

/** The floor in front of the shelf holds no surprises. */
export const moveInAisle: MovePawns = (pawns, inputs) =>
  movePawns(pawns, inputs, {
    halfWidth: shelfHalfWidth,
    halfDepth: findHalfDepth(pawns.length),
    edge: "WALL",
  });

/** In front of which bay somebody stands, from left to right. */
export function findBay({ x }: { x: number }): number {
  const bay = Math.floor((x + shelfHalfWidth) / bayWidth);
  return Math.min(bayCount - 1, Math.max(0, bay));
}

export function findBayCenter(bay: number): number {
  return (bay + 0.5) * bayWidth - shelfHalfWidth;
}

export function findBayOf(place: number): number {
  return Math.floor(place / boardCount);
}

/** Next to each other, with the same distance to the middle on both sides. */
export function createAislePawns(places: readonly number[]): Pawn[] {
  const space = (2 * shelfHalfWidth) / places.length;
  return places.map((place) =>
    createPawn((place + 0.5) * space - shelfHalfWidth, 0.4),
  );
}

export function createStocktakingRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: StocktakingDetails } {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const places = shuffle(random, everybody);
  const { rounds, points, answerSteps, shutterSteps } = stocktaking;
  const lastRound = rounds.length - 1;
  let round: StockRound = { number: 0, startsAt: stocktaking.firstOpeningAt };
  let secret = drawSecret(random, 0);
  let solution: Solution | undefined;
  let scores = everybody.map(() => 0);
  /** Equal scores are decided by who needed less time. */
  const delays = everybody.map(() => 0);
  /** Since when somebody has been in front of the right bay. */
  const arrivals = new Map<number, number>();
  let step = 0;
  let isOver = false;

  function findVisibleShelf(): Pick<StocktakingDetails, "before" | "after"> {
    const { closedAt, reopensAt, leavesAt } = findSchedule(round);
    if (step >= round.startsAt && step < closedAt) {
      return { before: secret.shelf };
    }
    const isBack = step >= reopensAt && step < leavesAt + shutterSteps;
    return isBack ? { after: secret.after } : {};
  }

  /** Whoever leaves and comes back was there later. */
  function noteArrivals(
    pawns: readonly Pawn[],
    seenSteps: readonly (number | undefined)[],
  ): void {
    pawns.forEach((pawn, index) => {
      if (findBay(pawn) !== secret.bay) arrivals.delete(index);
      else if (!arrivals.has(index)) {
        const { reopensAt } = findSchedule(round);
        const wasThere = step === reopensAt;
        const { thinkingSteps } = stocktaking;
        // What counts is what was on the screen, not how long the news took.
        const time = seenSteps[index] ?? step;
        arrivals.set(index, wasThere ? reopensAt + thinkingSteps : time);
      }
    });
  }

  function endRound(): void {
    const { reopensAt } = findSchedule(round);
    const times = everybody.map((index) => arrivals.get(index) ?? Infinity);
    const { worth } = rounds[round.number] ?? { worth: 1 };
    const earned = times.map((time) => {
      if (time === Infinity) return 0;
      const faster = times.filter((other) => other < time).length;
      return (points[Math.min(faster, points.length - 1)] ?? 0) * worth;
    });
    scores = scores.map((score, index) => score + (earned[index] ?? 0));
    times.forEach((time, index) => {
      const longest = shutterSteps + answerSteps;
      const delay = Math.min(longest, Math.max(0, time - reopensAt));
      delays[index] = (delays[index] ?? 0) + delay;
    });
    const { change, place, before } = secret;
    solution = { change, place, before, points: earned };
  }

  const rules = {
    pawns: createAislePawns(places),
    get details(): StocktakingDetails {
      return {
        places,
        round,
        scores,
        ...findVisibleShelf(),
        ...(solution && { solution }),
      };
    },
    step: ((pawns, inputs, currentStep) => {
      step = currentStep;
      const { reopensAt, endsAt, leavesAt, nextStartsAt } = findSchedule(round);
      if (!isOver && step === nextStartsAt) {
        round = { number: round.number + 1, startsAt: step };
        secret = drawSecret(random, round.number);
        solution = undefined;
        arrivals.clear();
      }
      const moved = moveInAisle(pawns, inputs, step);
      if (step >= reopensAt && step <= endsAt) {
        noteArrivals(
          moved,
          inputs.map(({ seenStep }) => seenStep),
        );
      }
      if (step === endsAt) endRound();
      if (step === leavesAt && round.number === lastRound) isOver = true;
      return moved;
    }) satisfies MovePawns,
    get isOver() {
      return isOver;
    },
    rank() {
      const compare = (one: number, other: number) =>
        (scores[other] ?? 0) - (scores[one] ?? 0) ||
        (delays[one] ?? 0) - (delays[other] ?? 0);
      const groups: number[][] = [];
      for (const index of everybody.toSorted(compare)) {
        const group = groups.at(-1);
        const [best] = group ?? [];
        if (group && best !== undefined && compare(best, index) === 0) {
          group.push(index);
        } else groups.push([index]);
      }
      return groups;
    },
  };
  return rules;
}

/** Everything about one round that nobody may know in advance. */
interface Secret {
  /** What everybody has to remember, and what is there afterwards. */
  readonly shelf: Shelf;
  readonly after: Shelf;
  readonly bay: number;
  readonly change: Change;
  /** Where something is different, and what was there before. */
  readonly place: number;
  readonly before: Good;
}

export function drawSecret(random: Random, number: number): Secret {
  const { rounds } = stocktaking;
  const plan = rounds[Math.min(number, rounds.length - 1)];
  if (!plan) throw new Error("There is no round");
  const { goodCount, change } = plan;
  const shelf = drawShelf(random, goodCount);
  const bays = range(bayCount).map((bay) =>
    listPlaces(bay).filter((place) => shelf[place]),
  );
  // Nothing disappears from a bay in which it was alone. An empty bay would
  // tell everybody where it was, even if they had their eyes closed.
  const least = change === "MISSING" ? 2 : 1;
  const suitable = bays.filter(({ length }) => length >= least);
  const place = drawFrom(random, drawFrom(random, suitable));
  const before = shelf[place] as Good;
  const after = shelf.with(
    place,
    change === "MISSING" ? undefined : drawNewGood(random, shelf),
  );
  return { shelf, after, bay: findBayOf(place), change, place, before };
}

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

function listPlaces(bay: number): number[] {
  return range(boardCount).map((board) => bay * boardCount + board);
}

/** Something is in every bay, and nothing is there twice. */
function drawShelf(random: Random, goodCount: number): Shelf {
  let shelf: Shelf = range(placeCount).map(() => undefined);
  for (const count of range(goodCount)) {
    const free = range(bayCount)
      .map((bay) => listPlaces(bay).filter((place) => !shelf[place]))
      .filter(({ length }) => length > 0);
    // One for every bay, and only then a second one for some of them.
    const places =
      free[count] && count < bayCount ? free[count] : drawFrom(random, free);
    shelf = shelf.with(drawFrom(random, places), drawNewGood(random, shelf));
  }
  return shelf;
}

/** Something that is not in the shelf yet. */
function drawNewGood(random: Random, shelf: Shelf): Good {
  return drawFrom(
    random,
    goods.filter((good) => !shelf.includes(good)),
  );
}

/** The same items in any order. */
function shuffle<Item>(random: Random, items: readonly Item[]): Item[] {
  const left = [...items];
  return items.map(() => {
    const [drawn] = left.splice(drawInteger(random, 0, left.length - 1), 1);
    return drawn as Item;
  });
}
