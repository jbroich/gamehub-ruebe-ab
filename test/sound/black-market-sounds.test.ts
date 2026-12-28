import { expect, test } from "vitest";
import {
  dropSeconds,
  MarketWatch,
  outSecondsOf,
  totalSecondsOf,
} from "../../src/client/minigames/black-market/market-watch.ts";
import { createBlackMarketSounds } from "../../src/client/minigames/black-market/sounds.ts";
import {
  type BlackMarketDetails,
  type BlackMarketPrivateDetails,
  createBlackMarketPawns,
  type Good,
  type Sale,
} from "../../src/shared/minigames/black-market.ts";
import { idle, stepsPerSecond } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const forSale: BlackMarketDetails = {
  figureCount: 3,
  comesAt: 1,
  opensAt: 1,
  closesAt: 196,
  shown: ["SILVER"],
  hasBid: [false, false, false],
  log: [],
};
const mine: BlackMarketPrivateDetails = { position: 0, bid: 0, isDone: false };

function open(own?: BlackMarketPrivateDetails) {
  const watch = new MarketWatch(forSale, own);
  const pawns = createBlackMarketPawns(3);
  const position = own?.position ?? -1;
  const show = listenToGame(createBlackMarketSounds(watch), pawns, position);
  /** Holds or taps keys, and says what was heard, step by step. */
  const press = (keys: readonly number[], from = 40) =>
    keys.map((x, index) => {
      const step = from + index;
      const inputs = pawns.map(() => ({ ...idle, x }));
      watch.move(pawns, inputs, step);
      return show({ step }).names;
    });
  return { watch, show, press };
}

test("the crate is heard once, when it hits the ground", () => {
  const { show } = open();
  const heard: number[] = [];
  for (let seenStep = 0; seenStep < 60; seenStep++) {
    const { names } = show({ step: seenStep + 6, seenStep });
    if (names.includes("crate lands")) heard.push(seenStep);
  }
  expect(heard).toEqual([1 + Math.ceil(dropSeconds * stepsPerSecond)]);
});

/** The keys of somebody who changes a bid by one, so many times. */
const tap = (direction: number, times: number) =>
  Array.from({ length: 24 }, (_, step) =>
    step % 2 === 0 && step < 2 * times ? direction : 0,
  );

test("nobody hears how high a bid is, or in which direction it goes", () => {
  const listen = (keys: readonly number[]) => {
    const { show, press } = open(mine);
    show({ step: 39 });
    return press(keys).flat();
  };
  expect(listen(tap(1, 1))).toEqual(["Schwarzmarkt counting"]);
  for (const times of [2, 5, 12]) {
    expect(listen(tap(1, times))).toEqual(listen(tap(1, 1)));
  }
});

test("less sounds like more", () => {
  const listen = (direction: number) => {
    const { watch, show, press } = open(mine);
    show({ step: 39 });
    press(tap(1, 6));
    watch.update(forSale, { ...mine, bid: 6 });
    return press(tap(direction, 1), 80);
  };
  expect(listen(-1)).toEqual(listen(1));
  expect(listen(-1).flat()).toEqual(["Schwarzmarkt counting"]);
});

test("a crack in the crate changes nothing that is heard", () => {
  const listen = (glimpse?: Good) => {
    const { watch, show } = open({ ...mine, ...(glimpse && { glimpse }) });
    const heard = [];
    for (let step = 2; step < 60; step++) heard.push(show({ step }).names);
    watch.update({ ...forSale, comesAt: 200, opensAt: 200, log: [sale] }, mine);
    for (let step = 61; step < 170; step++) heard.push(show({ step }).names);
    return heard;
  };
  expect(listen("GOLD")).toEqual(listen());
  expect(listen("STINK_BOMB")).toEqual(listen());
});

const sale: Sale = {
  step: 60,
  shown: ["SILVER"],
  hidden: ["STINK_BOMB", "GOLD"],
  bids: [3, 0, 6],
  buyer: 2,
};

test("everybody hears who has handed in a bid, but only once", () => {
  const { watch, show } = open(mine);
  show({ step: 40 });
  watch.update({ ...forSale, hasBid: [false, true, false] }, mine);
  expect(show({ step: 41 }).names).toEqual(["Schwarzmarkt bid"]);
  expect(show({ step: 42 }).names).toEqual([]);
  // Once the time is up, nobody else hands in anything.
  watch.update({ ...forSale, comesAt: 200, opensAt: 200, log: [sale] }, mine);
  expect(show({ step: 62, seenStep: 56 }).names).toEqual([]);
});

/** Everything about a sale, in seconds after the bids were opened. */
function listenToSale(one: Sale) {
  const { watch, show } = open();
  show({ step: 60, seenStep: 54 });
  const { shown: _, ...sold } = forSale;
  watch.update({ ...sold, opensAt: 300, log: [one] });
  const heard: { name: string; seconds: number }[] = [];
  for (let seenStep = 55; seenStep < 170; seenStep += 0.5) {
    const seconds = (seenStep - one.step) / stepsPerSecond;
    const { names } = show({ step: seenStep + 6, seenStep });
    heard.push(...names.map((name) => ({ name, seconds })));
  }
  return heard;
}

test("one thing after the other comes out, and nothing before it is seen", () => {
  const heard = listenToSale(sale);
  expect(heard.map(({ name }) => name)).toEqual([
    "Schwarzmarkt hammer",
    "Schwarzmarkt boards burst",
    "cash is paid",
    "Schwarzmarkt stink bomb",
    "Schwarzmarkt treasure",
    "cash is caught",
  ]);
  const secondsOf = (wanted: string) =>
    heard.find(({ name }) => name === wanted)?.seconds;
  expect(secondsOf("Schwarzmarkt hammer")).toBe(0);
  expect(secondsOf("Schwarzmarkt stink bomb")).toBeGreaterThan(outSecondsOf(0));
  expect(secondsOf("Schwarzmarkt treasure")).toBeGreaterThan(outSecondsOf(1));
  const total = totalSecondsOf(sale);
  expect(secondsOf("cash is caught")).toBeGreaterThanOrEqual(total);
});

test("a crate that nobody wants costs nobody anything", () => {
  const { buyer: _, ...unsold } = sale;
  const names = listenToSale({ ...unsold, bids: [0, 0, 0] }).map(
    ({ name }) => name,
  );
  expect(names.at(-1)).toBe("shrug");
  expect(names).not.toContain("cash is paid");
});

test("rubbish costs once more", () => {
  const heard = listenToSale({ ...sale, hidden: ["RAT", "STINK_BOMB"] });
  expect(heard.filter(({ name }) => name === "cash is paid")).toHaveLength(2);
});
