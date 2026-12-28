// Schwarzmarkt: five crates, one after the other, and nobody knows everything
// that is in them. Everybody bids in secret, then all bids are opened at once. The
// highest one gets the crate, pays, and has to live with what is inside.
//
// Something sticks out at the top for everybody to see. What lies below, each of
// them only sees in part, through a crack on their own side. Without that, bidding
// would be a lottery: simulated rounds showed that careful bidding hardly paid.
//
// What remains cheatable: all crates come from a generator with 32 bits. Whoever
// tries out all of its states and compares them with the crates that are already
// open could predict the others. That is the same for every secret of the game.

import { createPawn, stepsPerSecond, type Input } from "../movement.ts";
import { drawFrom, drawInteger, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** What may be in a crate, and what it is worth. Rubbish has to be paid for. */
export const goods = {
  GOLD: 7,
  SILVER: 5,
  TRUFFLE: 3,
  SOUP: 2,
  SHOE: 0,
  FISH: -2,
  RAT: -3,
  STINK_BOMB: -5,
} as const;
export type Good = keyof typeof goods;

/** Every number of the rules. Times are in steps. */
export const blackMarket = {
  /** What everybody begins with, in toads. That is what money is called here. */
  startToads: 12,
  /** Whoever has nothing left still finds one in some pocket. */
  leastToads: 1,
  /**
   * How many things in which crate everybody sees, and how many are hidden. The
   * last one is worth more, so it may still turn everything around.
   */
  crates: [
    { shown: 1, hidden: 2 },
    { shown: 1, hidden: 2 },
    { shown: 1, hidden: 2 },
    { shown: 1, hidden: 2 },
    { shown: 2, hidden: 2 },
  ],
  /** Every kind is in here as often as it is likely. */
  stock: [
    "GOLD",
    "SILVER",
    "SILVER",
    "TRUFFLE",
    "TRUFFLE",
    "SOUP",
    "SOUP",
    "SHOE",
    "FISH",
    "RAT",
    "STINK_BOMB",
  ],
  /** The first time, everybody still has to find the keys. */
  firstBiddingSteps: 6.5 * stepsPerSecond,
  biddingSteps: 4.8 * stepsPerSecond,
  /** Once everybody has handed in a bid, there is one breath before they open. */
  hushSteps: 0.4 * stepsPerSecond,
  /** All bids are up, and everybody looks who has the highest one. */
  bidsShownSteps: 1.1 * stepsPerSecond,
  /** Then one thing after the other comes out, */
  goodShownSteps: 0.32 * stepsPerSecond,
  /** and in the end, everybody needs a moment to be happy or not. */
  totalShownSteps: 1.1 * stepsPerSecond,
  /** So far from the crate, the nearest ones stand, and so far apart are all. */
  nearestX: 1.5,
  space: 1.12,
  /** With the key held down, a bid changes on its own after a moment, */
  holdSteps: 10,
  /** and from then on this often. */
  repeatSteps: 3,
} as const;

/** What happened to a crate. */
export interface Sale {
  readonly step: number;
  /** What everybody could see from the beginning, */
  readonly shown: readonly Good[];
  /** and what came out in the end. */
  readonly hidden: readonly Good[];
  /** By position. 0 means that somebody did not want it. */
  readonly bids: readonly number[];
  /** Missing if nobody wanted it. */
  readonly buyer?: number;
}

export interface BlackMarketDetails {
  readonly figureCount: number;
  /** From this step on, bids for the next crate count, */
  readonly opensAt: number;
  /** and in this one, they are opened. Earlier if everybody is done. */
  readonly closesAt: number;
  /** What sticks out of the crate that is for sale right now. */
  readonly shown?: readonly Good[];
  /** Everybody may know who is done, but not with how much. */
  readonly hasBid: readonly boolean[];
  /** Everything that is sold. Never anything about the next crate. */
  readonly log: readonly Sale[];
}

export interface BlackMarketPrivateDetails {
  readonly position: number;
  /** What this player sees through the crack, while the crate is for sale. */
  readonly glimpse?: Good;
  readonly bid: number;
  readonly isDone: boolean;
}

export interface BlackMarketRules extends MinigameRules {
  readonly details: BlackMarketDetails;
  privateDetailsFor(position: number): BlackMarketPrivateDetails;
}

/** A bid as it is being made, and what was down on the keyboard so far. */
export interface Bidding {
  readonly bid: number;
  readonly isDone: boolean;
  readonly direction: number;
  readonly heldSteps: number;
}

export const newBidding: Bidding = {
  bid: 0,
  isDone: false,
  direction: 0,
  heldSteps: 0,
};

/** One step of somebody at the keys. The page runs the same, to react at once. */
export function changeBid(
  { bid, isDone, direction, heldSteps }: Bidding,
  input: Input,
  toads: number,
): Bidding {
  if (isDone) return { bid, isDone, direction, heldSteps };
  if (input.jump) return { bid, isDone: true, direction: 0, heldSteps: 0 };
  // Up means more, and so does right.
  const wish = Math.sign(input.x) || -Math.sign(input.z);
  const held = wish !== 0 && wish === direction ? heldSteps + 1 : 0;
  const { holdSteps, repeatSteps } = blackMarket;
  const isRepeating =
    held >= holdSteps && (held - holdSteps) % repeatSteps === 0;
  const change = held === 0 || isRepeating ? wish : 0;
  return {
    bid: Math.min(toads, Math.max(0, bid + change)),
    isDone,
    direction: wish,
    heldSteps: held,
  };
}

/**
 * Two groups, with room for the crate between them. The first ones stand on the
 * left, like their cards on the page.
 */
export function createBlackMarketPawns(figureCount: number) {
  const { nearestX, space } = blackMarket;
  const leftCount = Math.ceil(figureCount / 2);
  return Array.from({ length: figureCount }, (_, position) => {
    const isLeft = position < leftCount;
    const place = isLeft ? leftCount - 1 - position : position - leftCount;
    const x = nearestX + place * space;
    // A bit further out, everybody stands a bit further ahead.
    return createPawn(isLeft ? -x : x, 0.22 * place);
  });
}

/** What a crate is worth. */
export function sumUp({ shown, hidden }: Pick<Sale, "shown" | "hidden">) {
  return [...shown, ...hidden].reduce((sum, good) => sum + goods[good], 0);
}

/** How long it takes until everybody has seen how a sale ended. */
export function findShowSteps(crateSize: number): number {
  const { bidsShownSteps, goodShownSteps, totalShownSteps } = blackMarket;
  return Math.round(
    bidsShownSteps + crateSize * goodShownSteps + totalShownSteps,
  );
}

/** What everybody has after every sale up to this step. */
export function readPurses(
  { figureCount, log }: Pick<BlackMarketDetails, "figureCount" | "log">,
  seenStep = Infinity,
): number[] {
  const { startToads, leastToads } = blackMarket;
  const purses = Array.from(
    { length: figureCount },
    () => startToads as number,
  );
  for (const sale of log) {
    const { step, buyer, bids } = sale;
    if (step > seenStep || buyer === undefined) continue;
    const left = (purses[buyer] ?? 0) - (bids[buyer] ?? 0) + sumUp(sale);
    purses[buyer] = Math.max(leastToads, left);
  }
  return purses;
}

export function createBlackMarketRules({
  figureCount,
  random,
}: MinigameStart): BlackMarketRules {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const crates = blackMarket.crates.map(({ shown, hidden }) =>
    packCrate(shown, hidden, figureCount, random),
  );
  let log: readonly Sale[] = [];
  let now = 0;
  let opensAt = 1;
  let closesAt = opensAt + blackMarket.firstBiddingSteps;
  let biddings: Bidding[] = everybody.map(() => newBidding);
  let isOver = false;

  function sell(step: number): void {
    const crate = crates[log.length];
    if (!crate) return;
    const bids = biddings.map(({ bid }) => bid);
    const purses = readPurses({ figureCount, log });
    const buyer = findBuyer(bids, purses, crate.lots);
    const { shown, hidden } = crate;
    const sale: Sale = { step, shown, hidden, bids };
    log = [...log, buyer === undefined ? sale : { ...sale, buyer }];
    opensAt = step + findShowSteps(shown.length + hidden.length);
    closesAt = opensAt + blackMarket.biddingSteps;
    biddings = everybody.map(() => newBidding);
  }

  return {
    pawns: createBlackMarketPawns(figureCount),
    get details() {
      const hasBid = biddings.map(({ isDone }) => isDone);
      const crate = now >= opensAt ? crates[log.length] : undefined;
      return {
        figureCount,
        opensAt,
        closesAt,
        ...(crate && { shown: crate.shown }),
        hasBid,
        log,
      };
    },
    privateDetailsFor(position) {
      const { bid, isDone } = biddings[position] ?? newBidding;
      // Through the crack of a crate that is not there yet, nobody sees a thing.
      const isForSale = now >= opensAt;
      const glimpse = crates[log.length]?.glimpses[position];
      return {
        position,
        bid,
        isDone,
        ...(isForSale && glimpse && { glimpse }),
      };
    },
    // The pawns never move, or they would tell what somebody is up to.
    step(pawns, inputs, step) {
      now = step;
      if (log.length === crates.length) {
        isOver ||= step >= opensAt;
        return [...pawns];
      }
      if (step < opensAt) return [...pawns];
      const purses = readPurses({ figureCount, log });
      biddings = biddings.map((bidding, position) =>
        changeBid(
          bidding,
          inputs[position] ?? idleInput,
          purses[position] ?? 0,
        ),
      );
      if (biddings.every(({ isDone }) => isDone)) {
        closesAt = Math.min(closesAt, step + blackMarket.hushSteps);
      }
      if (step >= closesAt) sell(step);
      return [...pawns];
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const purses = readPurses({ figureCount, log });
      // Whoever has only watched is worse than whoever has dared something.
      const scores = purses.map((toads, position) => {
        const crateCount = log.filter(({ buyer }) => buyer === position).length;
        return toads * (crates.length + 1) + crateCount;
      });
      const best = [...new Set(scores)].toSorted((a, b) => b - a);
      return best.map((score) =>
        everybody.filter((position) => scores[position] === score),
      );
    },
  };
}

const idleInput: Input = { x: 0, z: 0, jump: false, shove: false };

interface Crate {
  readonly shown: readonly Good[];
  readonly hidden: readonly Good[];
  /** What each of them sees through the crack on their side. */
  readonly glimpses: readonly Good[];
  /** Drawn in advance, for two who are equal in everything else. */
  readonly lots: readonly number[];
}

function packCrate(
  shownCount: number,
  hiddenCount: number,
  figureCount: number,
  random: Random,
): Crate {
  const draw = (length: number) =>
    Array.from({ length }, (): Good => drawFrom(random, blackMarket.stock));
  const shown = draw(shownCount);
  const hidden = draw(hiddenCount);
  // Everything is seen by about equally many, but nobody knows by whom.
  let order: number[] = [];
  const glimpses = Array.from({ length: figureCount }, (): Good => {
    if (order.length === 0) order = shuffle([...hidden.keys()], random);
    return hidden[order.pop() ?? 0] ?? "SHOE";
  });
  const lots = shuffle([...glimpses.keys()], random);
  return { shown, hidden, glimpses, lots };
}

function shuffle(numbers: number[], random: Random): number[] {
  const left = [...numbers];
  return numbers.map(() => {
    const drawn = drawInteger(random, 0, left.length - 1);
    return left.splice(drawn, 1)[0] ?? 0;
  });
}

/**
 * Whoever bids the most. If two bid the same, it goes to the poorer one. Not to
 * the faster one: with that, whoever decided at once won almost three times as
 * often in simulated rounds as whoever thought about it.
 */
function findBuyer(
  bids: readonly number[],
  purses: readonly number[],
  lots: readonly number[],
): number | undefined {
  const most = Math.max(...bids);
  // Nobody has to buy anything.
  if (most === 0) return undefined;
  const valueAt = (values: readonly number[], position: number) =>
    values[position] ?? 0;
  return [...bids.keys()]
    .filter((position) => bids[position] === most)
    .toSorted(
      (one, other) =>
        valueAt(purses, one) - valueAt(purses, other) ||
        valueAt(lots, one) - valueAt(lots, other),
    )[0];
}
