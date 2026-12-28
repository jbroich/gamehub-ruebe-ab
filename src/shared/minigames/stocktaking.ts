// Inventur: a shelf full of goods, a shutter, and afterwards something is
// different. Everybody runs to the bay in which it is, and the first ones there
// get the most points.

import {
  createPawn,
  movePawns,
  type Arena,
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
export type Change = "MISSING" | "REPLACED" | "SWAPPED";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const stocktaking = {
  /** The shelf consists of bays next to each other. Each one is an answer. */
  bayCount: 4,
  bayWidth: 2.7,
  /** From the bottom to the top. */
  boardCount: 2,
  /** So many places are next to each other on every board of a bay. */
  placesPerBoard: 2,
  halfDepth: 1.7,
  /** The first shutter opens once everybody can see it behind the "Los!". */
  firstOpeningAt: 21,
  /** Until a shutter is up or down. */
  shutterSteps: 7,
  /** Three seconds, as promised. */
  lookSteps: 90,
  closedSteps: 12,
  answerSteps: 96,
  /** Everybody gets to see what it was, and who knew it. */
  solutionSteps: 42,
  /** Before the shelf shows something new. */
  breakSteps: 12,
  /** For whoever was in front of the right bay first, second, and so on. */
  points: [3, 2, 1],
  rounds: [
    { goodCount: 6, changes: ["MISSING"], worth: 1 },
    { goodCount: 8, changes: ["REPLACED"], worth: 1 },
    { goodCount: 10, changes: ["MISSING", "REPLACED"], worth: 1 },
    { goodCount: 12, changes: ["SWAPPED", "REPLACED"], worth: 2 },
  ],
} as const satisfies {
  readonly rounds: readonly {
    readonly goodCount: number;
    readonly changes: readonly Change[];
    readonly worth: number;
  }[];
  readonly [name: string]: unknown;
};

const { bayCount, bayWidth, boardCount, placesPerBoard } = stocktaking;
export const shelfHalfWidth = (bayCount * bayWidth) / 2;
const placesPerBay = boardCount * placesPerBoard;
export const placeCount = bayCount * placesPerBay;

/** What is on every place, bay by bay, from the bottom left to the top right. */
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
  /** One place, or two if they were swapped. All of them are in one bay. */
  readonly places: readonly number[];
  /** What was there before, in the same order. */
  readonly before: readonly Good[];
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

const arena: Arena = {
  halfWidth: shelfHalfWidth,
  halfDepth: stocktaking.halfDepth,
  edge: "WALL",
};

/** The floor in front of the shelf holds no surprises. */
export const moveInAisle: MovePawns = (pawns, inputs) =>
  movePawns(pawns, inputs, arena);

/** In front of which bay somebody stands, from left to right. */
export function findBay({ x }: { x: number }): number {
  const bay = Math.floor((x + shelfHalfWidth) / bayWidth);
  return Math.min(bayCount - 1, Math.max(0, bay));
}

export function findBayCenter(bay: number): number {
  return (bay + 0.5) * bayWidth - shelfHalfWidth;
}

export function findBayOf(place: number): number {
  return Math.floor(place / placesPerBay);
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
      return { before: secret.before };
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
      // What counts is what was on the screen, not how long the news took.
      else if (!arrivals.has(index)) {
        arrivals.set(index, seenSteps[index] ?? step);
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
    const { change, changed, before } = secret;
    solution = {
      change,
      places: changed,
      before: changed.flatMap((place) => before[place] ?? []),
      points: earned,
    };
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
  readonly before: Shelf;
  readonly after: Shelf;
  readonly bay: number;
  readonly change: Change;
  readonly changed: readonly number[];
}

export function drawSecret(random: Random, number: number): Secret {
  const { rounds } = stocktaking;
  const plan = rounds[Math.min(number, rounds.length - 1)];
  if (!plan) throw new Error("There is no round");
  const before = drawShelf(random, plan.goodCount);
  const change = drawFrom<Change>(random, plan.changes);
  const place = drawPlaceFor(random, before, change);
  const bay = findBayOf(place);
  const after = [...before];
  if (change === "SWAPPED") {
    const others = listPlaces(bay).filter(
      (other) => before[other] && other !== place,
    );
    const partner = drawFrom(random, others);
    after[place] = before[partner];
    after[partner] = before[place];
    return { before, after, bay, change, changed: [place, partner] };
  }
  after[place] =
    change === "MISSING" ? undefined : drawGoodFor(random, before, bay);
  return { before, after, bay, change, changed: [place] };
}

/**
 * Every bay has the same chance, unless something disappears: that rather
 * happens where a lot is, or the emptiest bay would be a good guess.
 */
function drawPlaceFor(random: Random, shelf: Shelf, change: Change): number {
  const bays = Array.from({ length: bayCount }, (_, bay) =>
    listPlaces(bay).filter((place) => shelf[place]),
  ).filter(({ length }) => change === "REPLACED" || length > 1);
  if (change !== "MISSING") return drawFrom(random, drawFrom(random, bays));
  const fullest = Math.max(...bays.map(({ length }) => length));
  const full = bays.filter(({ length }) => length === fullest);
  return drawFrom(random, drawFrom(random, random() < 0.6 ? full : bays));
}

function listPlaces(bay: number): number[] {
  return Array.from(
    { length: placesPerBay },
    (_, place) => bay * placesPerBay + place,
  );
}

/**
 * Every bay has something in it and also a gap, and how much differs. Otherwise
 * whoever has not looked at all would see where something is missing.
 */
function drawShelf(random: Random, goodCount: number): Shelf {
  const shelf: (Good | undefined)[] = Array.from({ length: placeCount });
  const bays = Array.from({ length: bayCount }, (_, bay) => bay);
  const listEmpty = (bay: number) =>
    listPlaces(bay).filter((place) => !shelf[place]);
  for (let count = 0; count < goodCount; count++) {
    const open = bays.filter((bay) => listEmpty(bay).length > 1);
    const bay = bays[count] ?? drawFrom(random, open);
    shelf[drawFrom(random, listEmpty(bay))] = drawGoodFor(random, shelf, bay);
  }
  return shelf;
}

/** Something that is not in this bay yet, and rather something new. */
function drawGoodFor(random: Random, shelf: Shelf, bay: number): Good {
  const inBay = listPlaces(bay).map((place) => shelf[place]);
  const countOf = (good: Good) =>
    shelf.filter((other) => other === good).length;
  const suitable = goods.filter((good) => !inBay.includes(good));
  const fewest = Math.min(...suitable.map(countOf));
  return drawFrom(
    random,
    suitable.filter((good) => countOf(good) === fewest),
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
