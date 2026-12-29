import { describe, expect, test } from "vitest";
import { Board } from "../src/server/board.ts";
import { chooseForBot } from "../src/server/bot.ts";
import type {
  BoardMap,
  BoardView,
  Choice,
  Decision,
  ItemKind,
} from "../src/shared/board.ts";
import { itemKinds } from "../src/shared/board.ts";
import type { PadKind } from "../src/shared/map.ts";
import { createRandom, drawFrom } from "../src/shared/random.ts";

/** Pads in a circle, unless there are other ways. */
function createMap(
  kinds: readonly PadKind[],
  ways: Record<number, number[]> = {},
): BoardMap {
  return {
    pads: kinds.map((kind, pad) => ({
      x: pad,
      y: 0,
      z: 0,
      kind,
      area: "MARKET",
      next: (ways[pad] ?? [(pad + 1) % kinds.length]).map((to) => ({ to })),
    })),
    startPad: 0,
    homes: [],
    trapTargets: [0],
  };
}

const fill = (count: number, kind: PadKind) =>
  Array.from({ length: count }, () => kind);

/** From pad 0, a detour leads over pad 6 back to pad 2. */
const map = createMap(
  ["CASH", "TRAP", "TURF", "CASH", "TURF", "DUEL", "CASH"],
  { 0: [1, 6], 5: [0], 6: [2] },
);

function choose(
  decision: Decision,
  {
    cash = [10, 10, 10, 10],
    pads = [0, 0, 0, 0],
    turfs = [],
    stepsLeft = 0,
    round = 1,
    on = map,
    isStewEaten,
  }: {
    cash?: number[];
    pads?: number[];
    turfs?: BoardView["turfs"];
    stepsLeft?: number;
    round?: number;
    on?: BoardMap;
    isStewEaten?: true;
  } = {},
) {
  const view: BoardView = {
    you: 0,
    ...(isStewEaten && { isStewEaten }),
    round,
    rounds: 5,
    tempo: "BRISK",
    phase: "PAD",
    order: [...cash.keys()],
    turn: { figure: 0, stepsLeft },
    figures: cash.map((amount, figure) => ({
      cash: amount,
      pad: pads[figure] ?? 0,
    })),
    turfs,
    decision: { ...decision, remainingMs: 1000 },
  };
  // The choice must not depend on luck in any of these cases.
  const choices = new Set(
    Array.from({ length: 20 }, (_, seed) =>
      chooseForBot(view, createRandom(seed), on),
    ),
  );
  return [...choices];
}

const die = (...options: number[]): Decision => ({
  kind: "DIE",
  options,
  fallback: Math.max(...options),
});
const turf = (pad: number, price: number): Decision => ({
  kind: "TURF",
  options: [pad, "PASS"],
  fallback: "PASS",
  price,
});

describe("a bot with an item", () => {
  const optionOf = (item: ItemKind) => itemKinds.indexOf(item);
  const ask = (...items: ItemKind[]): Decision => ({
    kind: "ITEM",
    options: [...items.map(optionOf), "PASS"],
    fallback: "PASS",
  });

  test("never spends at the kiosk what the next turf costs", () => {
    const kiosk: Decision = {
      kind: "KIOSK",
      options: [...itemKinds.keys(), "PASS"],
      fallback: "PASS",
    };
    expect(choose(kiosk, { cash: [5, 0, 0, 0] })).toEqual(["PASS"]);
    expect(choose(kiosk, { cash: [30, 0, 0, 0] }).length).toBeGreaterThan(1);
  });

  test("glues whoever is ahead and about to step into a trap", () => {
    const glue: Decision = {
      kind: "GLUE",
      options: [1, 2, 3, "PASS"],
      fallback: "PASS",
    };
    const turfs = [{ pad: 2, owner: 2, takeoverPrice: 12 }];
    const on = createMap(["CASH", "TRAP", "TURF", "CASH", "CASH"]);
    expect(choose(glue, { on, turfs, pads: [3, 1, 0, 3] })).toEqual([2]);
  });

  test("takes the cart if no die leads to a turf", () => {
    const on = createMap([...fill(8, "CASH"), "TURF", ...fill(8, "CASH")]);
    expect(choose(ask("HAND_CART"), { on })).toEqual([optionOf("HAND_CART")]);
    expect(choose(ask("HAND_CART"), { on, pads: [9, 0, 0, 0] })).toEqual([
      optionOf("HAND_CART"),
    ]);
    expect(choose(ask("HAND_CART"), { on, cash: [7, 0, 0, 0] })).toEqual([
      "PASS",
    ]);
  });

  test("steals from the rich, and only if it is worth it", () => {
    const steal: Decision = {
      kind: "LONG_FINGERS",
      options: [1, 2, 3, "PASS"],
      fallback: "PASS",
    };
    const cash = [9, 2, 7, 4];
    expect(choose(steal, { cash })).toEqual([2]);
    const item = optionOf("LONG_FINGERS");
    expect(choose(ask("LONG_FINGERS"), { cash })).toEqual([item]);
    expect(choose(ask("LONG_FINGERS"), { cash: [9, 2, 1, 4] })).toEqual([
      "PASS",
    ]);
  });

  test("lets the loaded die show the way to a turf", () => {
    const on = createMap([...fill(4, "CASH"), "TURF", ...fill(9, "CASH")]);
    const loaded: Decision = {
      kind: "LOADED_DIE",
      options: [1, 2, 3, 4, "PASS"],
      fallback: "PASS",
    };
    expect(choose(loaded, { on })).toEqual([4]);
  });

  test("uses up what it has in the last round", () => {
    expect(choose(ask("THIRD_DIE"), { round: 5 })).toEqual([
      optionOf("THIRD_DIE"),
    ]);
  });
});

describe("a bot", () => {
  test("picks the die that leads to a turf it can pay", () => {
    expect(choose(die(1, 2))).toEqual([2]);
    // It buys the same one on the way, and finds cash behind it.
    expect(choose(die(2, 3))).toEqual([3]);
    expect(choose(die(2, 3), { cash: [7, 0, 0, 0] })).toEqual([3]);
    expect(choose(die(4, 1))).toEqual([4]);
  });

  test("does not walk to its own turf or through foreign ones", () => {
    const own = [{ pad: 2, owner: 0, takeoverPrice: 12 }];
    expect(choose(die(2, 3), { turfs: own })).toEqual([3]);
    const foreign = [{ pad: 2, owner: 1, takeoverPrice: 40 }];
    expect(choose(die(1, 3), { cash: [2, 0, 0, 0], turfs: foreign })).toEqual([
      1,
    ]);
    expect(choose(die(2, 6), { cash: [2, 0, 0, 0], turfs: foreign })).toEqual([
      6,
    ]);
  });

  test("takes the better way at a fork", () => {
    const way: Decision = { kind: "WAY", options: [1, 6], fallback: 1 };
    expect(choose(way, { stepsLeft: 1 })).toEqual([6]);
  });

  test("buys every turf it can pay, with a tower if the cash is there", () => {
    const pads = [2, 0, 0, 0];
    expect(choose(turf(2, 8), { pads, cash: [8, 0, 0, 0] })).toEqual([2]);
    const turfs = [{ pad: 2, owner: 1, takeoverPrice: 12 }];
    const takeover = { pads, turfs, cash: [12, 0, 0, 0] };
    expect(choose(turf(2, 12), takeover)).toEqual([2]);
    const both = {
      ...turf(2, 8),
      options: [2, "WITH_TOWER", "PASS"],
    } as const;
    expect(choose(both, { pads, cash: [18, 0, 0, 0] })).toEqual(["WITH_TOWER"]);
  });

  test("rather keeps the cash for something better on the same way", () => {
    // Two steps ahead, another turf is free.
    const pads = [2, 0, 0, 0];
    const turfs = [{ pad: 2, owner: 0, takeoverPrice: 12 }];
    const extend = {
      kind: "EXTEND",
      options: [2, "PASS"],
      fallback: "PASS",
      price: 10,
    } as const;
    const near = { pads, turfs, cash: [10, 0, 0, 0] };
    expect(choose(extend, { ...near, stepsLeft: 2 })).toEqual(["PASS"]);
    expect(choose(extend, { ...near, stepsLeft: 1 })).toEqual([2]);
    expect(
      choose(extend, { ...near, cash: [18, 0, 0, 0], stepsLeft: 2 }),
    ).toEqual([2]);
  });

  test("spends everything in the last round", () => {
    const turfs = [{ pad: 2, owner: 1, takeoverPrice: 22 }];
    const pads = [2, 0, 0, 0];
    expect(
      choose(turf(2, 22), { pads, turfs, cash: [22, 0, 0, 0], round: 5 }),
    ).toEqual([2]);
  });

  test("only swaps with someone who has a better place", () => {
    const swap: Decision = {
      kind: "SWAP",
      options: [1, 2, 3, "PASS"],
      fallback: "PASS",
    };
    // Only the first half of the way has turfs.
    const on = createMap([...fill(6, "TURF"), ...fill(8, "TRAP")]);
    expect(choose(swap, { on, pads: [7, 8, 1, 7] })).toEqual([2]);
    expect(choose(swap, { on, pads: [1, 8, 7, 7] })).toEqual(["PASS"]);
    expect(choose(swap, { on, pads: [1, 1, 1, 1] })).toEqual(["PASS"]);
  });

  test("takes on the leader, unless there is nothing to win or too much to lose", () => {
    const duel: Decision = {
      kind: "DUEL",
      options: [1, 2, 3, "PASS"],
      fallback: "PASS",
    };
    const turfs = [{ pad: 2, owner: 2, takeoverPrice: 12 }];
    expect(choose(duel, { turfs })).toEqual([2]);
    expect(choose(duel, { turfs, cash: [3, 9, 9, 9] })).toEqual(["PASS"]);
    expect(choose(duel, { turfs, cash: [9, 0, 1, 3] })).toEqual(["PASS"]);
    expect(choose(duel, { turfs, cash: [9, 9, 1, 3] })).toEqual([1]);
  });
});

test.each([4, 6])("a bot beats players without a plan (%i)", (figureCount) => {
  let winCount = 0;
  for (let seed = 0; seed < 100; seed++) {
    const random = createRandom(seed);
    const board = new Board({ figureCount, rounds: 8, random, now: 0 });
    const bot = seed % figureCount;
    for (let now = 0; !board.placements; now += 200) {
      board.advance(now);
      for (let figure = 0; figure < figureCount; figure++) {
        const decision = board.decisionOf(figure);
        if (!decision) continue;
        const choice: Choice =
          figure === bot
            ? chooseForBot(board.viewFor(figure), random)
            : drawFrom(random, decision.options);
        expect(board.decide(figure, decision.kind, choice)).toBe(true);
      }
      const figures = board.requestedGame?.figures ?? [];
      const lots = new Map(figures.map((figure) => [figure, random()]));
      const order = figures.toSorted(
        (a, b) => (lots.get(a) ?? 0) - (lots.get(b) ?? 0),
      );
      board.finishGame(order.map((figure) => [figure]));
    }
    if (board.placements[bot] === 1) winCount++;
  }
  // Everybody may buy on the way, so there is less to do wrong than before.
  // Still, luck alone would only be half of that.
  expect(winCount).toBeGreaterThan(200 / figureCount);
});

test("likes a stew better than nothing, and less once it is eaten", () => {
  const on = createMap(["CASH", "STEW", "TRAP", "CASH", "CASH", "CASH"]);
  expect(choose(die(1, 2), { on })).toEqual([1]);
  // Finding cash is worth more than what is left in the pot.
  expect(choose(die(1, 3), { on, isStewEaten: true })).toEqual([3]);
});
