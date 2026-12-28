import { describe, expect, test, vi } from "vitest";
import { blackMarket as game } from "../src/server/minigames/black-market.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  blackMarket,
  type BlackMarketDetails,
  type BlackMarketPrivateDetails,
  changeBid,
  createBlackMarketPawns,
  createBlackMarketRules,
  findShowSteps,
  goods,
  newBidding,
  readPurses,
  sumUp,
} from "../src/shared/minigames/black-market.ts";
import { idle, stepsPerSecond, type Input } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** Hundreds of rounds take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const more: Input = { ...idle, x: 1 };
const done: Input = { ...idle, jump: true };

function startRound(figureCount = 3, seed = 1) {
  const rules = createBlackMarketRules({
    figureCount,
    random: createRandom(seed),
  });
  let step = 0;
  const pass = (inputs: readonly Input[] = []) => {
    rules.step(rules.pawns, inputs, ++step);
  };
  const waitUntilOpen = () => {
    while (step < rules.details.opensAt) pass();
  };
  return {
    rules,
    pass,
    waitUntilOpen,
    get step() {
      return step;
    },
    /**
     * Everybody makes a bid, and hands it in after so many steps, in the order of
     * `delays`. Whoever has none waits until the time is up.
     */
    sell(
      bids: readonly number[],
      delays: readonly (number | undefined)[] = [],
    ) {
      waitUntilOpen();
      const { length } = rules.details.log;
      const from = step;
      while (rules.details.log.length === length) {
        const passed = step - from;
        pass(
          bids.map((bid, position) => {
            const delay = delays[position];
            if (delay !== undefined && passed >= 40 + delay) return done;
            const { bid: now } = rules.privateDetailsFor(position);
            return now < bid && passed % 2 === 0 ? more : idle;
          }),
        );
      }
      return rules.details.log.at(-1);
    },
  };
}

describe("a bid", () => {
  const press = (inputs: readonly Input[], toads = 12) =>
    inputs.reduce(
      (bidding, input) => changeBid(bidding, input, toads),
      newBidding,
    );
  const hold = (input: Input, count: number) => range(count).map(() => input);

  test("goes up and down with every press", () => {
    expect(press([more, idle, more, idle, more]).bid).toBe(3);
    expect(press([more, idle, more, idle, { ...idle, x: -1 }]).bid).toBe(1);
    // Up and down mean the same as right and left.
    expect(press([{ ...idle, z: -1 }]).bid).toBe(1);
  });

  test("runs on its own as long as the key is down, but not at once", () => {
    expect(press(hold(more, blackMarket.holdSteps)).bid).toBe(1);
    expect(press(hold(more, blackMarket.holdSteps + 1)).bid).toBe(2);
    const seconds = 2 * stepsPerSecond;
    expect(press(hold(more, seconds), 50).bid).toBeGreaterThan(12);
  });

  test("is never below nothing or above what somebody has", () => {
    expect(press(hold({ ...idle, x: -1 }, 60)).bid).toBe(0);
    expect(press(hold(more, 200), 7).bid).toBe(7);
  });

  test("stays as it is once it is handed in", () => {
    const handedIn = press([more, idle, more, done, idle, more, idle, more]);
    expect(handedIn).toMatchObject({ bid: 2, isDone: true });
  });
});

describe("a sale", () => {
  test("goes to the highest bid, and only that one pays", () => {
    const round = startRound();
    const sale = round.sell([2, 5, 4]);
    expect(sale).toMatchObject({ bids: [2, 5, 4], buyer: 1 });
    if (!sale) throw new Error("Nothing was sold");
    const { startToads, leastToads } = blackMarket;
    const left = Math.max(leastToads, startToads - 5 + sumUp(sale));
    expect(readPurses(round.rules.details)).toEqual([
      startToads,
      left,
      startToads,
    ]);
  });

  test("does not get any better by deciding quickly", () => {
    for (const seed of range(20)) {
      const buyers = [
        [3, 9, 0],
        [9, 3, 0],
        [undefined, 0, 5],
      ].map((delays) => startRound(3, seed).sell([4, 4, 4], delays)?.buyer);
      expect(new Set(buyers).size).toBe(1);
    }
  });

  test("goes to the poorer one if both bid the same", () => {
    let comparedCount = 0;
    for (const seed of range(40)) {
      const round = startRound(2, seed);
      round.sell([3, 0]);
      const [first = 0, second = 0] = readPurses(round.rules.details);
      if (first === second || Math.min(first, second) < 2) continue;
      expect(round.sell([2, 2])?.buyer).toBe(first < second ? 0 : 1);
      comparedCount++;
    }
    expect(comparedCount).toBeGreaterThan(20);
  });

  test("is up to a lot if both have the same as well", () => {
    const wins = range(400).filter(
      (seed) => startRound(2, seed).sell([2, 2])?.buyer === 0,
    );
    expect(wins.length).toBeGreaterThan(160);
    expect(wins.length).toBeLessThan(240);
  });

  test("does not take place if nobody wants anything", () => {
    const round = startRound();
    const sale = round.sell([0, 0, 0]);
    expect(sale).not.toHaveProperty("buyer");
    expect(readPurses(round.rules.details)).toEqual([12, 12, 12]);
  });

  test("ends early once everybody is done, and otherwise on time", () => {
    const quick = startRound();
    quick.sell([1, 1, 1], [0, 0, 0]);
    const [first] = blackMarket.crates;
    const { lookSteps, biddingSteps } = first;
    expect(quick.step).toBeLessThan(lookSteps + biddingSteps / 2);
    const slow = startRound();
    slow.sell([1, 1, 1], [0, 0]);
    expect(slow.step).toBe(1 + lookSteps + biddingSteps);
  });

  test("leaves everybody at least one toad", () => {
    const bankrupt = range(300)
      .map((seed) => {
        const round = startRound(2, seed);
        round.sell([0, 0]);
        const sale = round.sell([12, 0]);
        return { sale, purse: readPurses(round.rules.details)[0] };
      })
      .filter(({ sale }) => sale && sumUp(sale) < 0);
    expect(bankrupt.length).toBeGreaterThan(5);
    for (const { purse } of bankrupt)
      expect(purse).toBe(blackMarket.leastToads);
  });

  test("nobody can bid for a crate that is not there yet", () => {
    const round = startRound();
    round.sell([1, 2, 3]);
    round.pass([done, done, more]);
    expect(round.rules.details.hasBid).toEqual([false, false, false]);
    expect(round.rules.details).not.toHaveProperty("shown");
    // It is there for a while before the first bid counts, so that nobody has to
    // find out in a hurry what it is about.
    const { comesAt, opensAt } = round.rules.details;
    expect(opensAt - comesAt).toBeGreaterThan(1.5 * stepsPerSecond);
    while (round.step < comesAt) round.pass();
    expect(round.rules.details.shown).toHaveLength(1);
    round.pass([done, done, more]);
    expect(round.rules.details.hasBid).toEqual([false, false, false]);
  });

  test("the first crate is open and worth something", () => {
    for (const seed of range(200)) {
      const round = startRound(4, seed);
      round.pass();
      expect(round.rules.privateDetailsFor(2)).not.toHaveProperty("glimpse");
      const sale = round.sell([0, 0, 0, 0]);
      expect(sale?.hidden).toEqual([]);
      const worth = sale ? sumUp(sale) : 0;
      expect(worth).toBeGreaterThanOrEqual(blackMarket.leastOpenWorth);
    }
  });
});

describe("a round", () => {
  test("ends after four crates, once the last one has been looked at", () => {
    const round = startRound(4);
    const { crates } = blackMarket;
    for (const { shown, hidden } of crates) {
      expect(round.rules.isOver).toBe(false);
      const sale = round.sell([3, 1, 2, 0]);
      expect(sale?.shown).toHaveLength(shown);
      expect(sale?.hidden).toHaveLength(hidden);
    }
    const [last] = round.rules.details.log.slice(-1);
    const showSteps = last ? findShowSteps(last) : 0;
    for (let count = 1; count < showSteps; count++) round.pass();
    expect(round.rules.isOver).toBe(false);
    round.pass();
    expect(round.rules.isOver).toBe(true);
    expect(round.rules.details.log).toHaveLength(crates.length);
  });

  test("ranks by toads, and then by courage", () => {
    for (const seed of range(40)) {
      const round = startRound(4, seed);
      for (const _ of blackMarket.crates) round.sell([3, 1, 0, 0]);
      const purses = readPurses(round.rules.details);
      const ranking = round.rules.rank();
      expect(ranking.flat().toSorted()).toEqual([0, 1, 2, 3]);
      const amounts = ranking.flat().map((position) => purses[position] ?? 0);
      expect(amounts).toEqual(amounts.toSorted((a, b) => b - a));
      // The two who only watched share a place.
      expect(ranking.find((group) => group.includes(2))).toContain(3);
      if (purses[0] !== purses[2]) continue;
      const placeOf = (position: number) =>
        ranking.findIndex((group) => group.includes(position));
      expect(placeOf(0)).toBeLessThan(placeOf(2));
    }
  });

  test.each([2, 3, 4, 5, 6])("%i figures stand in one row", (count) => {
    const places = createBlackMarketPawns(count).map(({ x }) => x);
    expect(places).toHaveLength(count);
    expect(places.reduce((sum, x) => sum + x, 0)).toBeCloseTo(0);
    places.slice(1).forEach((x, index) => {
      expect(x - (places[index] ?? 0)).toBeCloseTo(blackMarket.space);
    });
  });
});

describe("a crack in a crate", () => {
  test("shows something that is really in there", () => {
    for (const seed of range(50)) {
      const round = startRound(4, seed);
      round.sell([0, 0, 0, 0]);
      round.waitUntilOpen();
      const glimpses = range(4).map(
        (position) => round.rules.privateDetailsFor(position).glimpse,
      );
      const { hidden } = round.sell([1, 0, 0, 0]) ?? { hidden: [] };
      for (const glimpse of glimpses) expect(hidden).toContain(glimpse);
      // Between all of them, somebody has seen everything.
      expect(new Set(glimpses)).toEqual(new Set(hidden));
    }
  });

  test("shows nothing before the crate is there", () => {
    const round = startRound();
    expect(round.rules.privateDetailsFor(0)).not.toHaveProperty("glimpse");
    round.sell([1, 0, 0]);
    expect(round.rules.privateDetailsFor(0)).not.toHaveProperty("glimpse");
    round.waitUntilOpen();
    expect(round.rules.privateDetailsFor(0)).toHaveProperty("glimpse");
  });
});

describe("nobody finds out", () => {
  /** Everything the second one and the audience get, until bids are opened. */
  function listen(bid: number) {
    const round = startRound();
    round.waitUntilOpen();
    const heard: string[] = [];
    for (let passed = 0; passed < 90; passed++) {
      const isPressing = passed % 3 === 0 && passed < 3 * bid;
      round.pass([passed >= 60 ? done : isPressing ? more : idle]);
      const { details, pawns } = round.rules;
      const own = round.rules.privateDetailsFor(1);
      heard.push(JSON.stringify([details, pawns, own]));
    }
    return { heard, secret: round.rules.privateDetailsFor(0) };
  }

  test("how much somebody bids, only that they have", () => {
    const [low, high] = [listen(1), listen(11)];
    expect(low.secret.bid).toBe(1);
    expect(high.secret.bid).toBe(11);
    expect(high.heard).toEqual(low.heard);
    expect(low.heard.at(-1)).toContain('"hasBid":[true,false,false]');
  });

  test("what is hidden, or what comes next", () => {
    for (const seed of range(30)) {
      const round = startRound(3, seed);
      for (const _ of blackMarket.crates) {
        round.waitUntilOpen();
        const { details } = round.rules;
        const text = JSON.stringify({ ...details, log: [] });
        const mentioned = Object.keys(goods).filter((good) =>
          text.includes(`"${good}"`),
        );
        // Nothing but what sticks out for everybody to see.
        expect(new Set(mentioned)).toEqual(new Set(details.shown));
        round.sell([1, 2, 3]);
      }
    }
  });
});

describe("a bot", () => {
  const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

  function play(seed: number, figureCount: number) {
    const line = range(figureCount).map(
      (position) => strengths[(seed + position) % 3] as BotStrength,
    );
    const { rules, createBot } = game.create({
      figureCount,
      random: createRandom(seed),
    });
    const bots = line.map((strength, position) =>
      createBot({
        position,
        strength,
        random: createRandom(1000 * seed + position),
      }),
    );
    let step = 0;
    while (!rules.isOver) {
      step++;
      const inputs = bots.map((steer) => steer(rules.pawns, step));
      rules.step(rules.pawns, inputs, step);
    }
    const { log } = rules.details as BlackMarketDetails;
    return { line, log, ranking: rules.rank(), seconds: step / stepsPerSecond };
  }

  test("does the same whatever the others hide", () => {
    let comparedCount = 0;
    const bids = new Set<number>();
    for (const seed of range(80)) {
      /** What it does if somebody else bids a lot, or nothing. */
      const watch = (rival: Input) => {
        const { rules, createBot } = game.create({
          figureCount: 2,
          random: createRandom(seed),
        });
        const steer = createBot({
          position: 1,
          strength: "AVERAGE",
          random: createRandom(seed),
        });
        const inputs: Input[] = [];
        for (let step = 1; step <= 150; step++) {
          const input = steer(rules.pawns, step);
          inputs.push(input);
          rules.step(rules.pawns, [rival, input], step);
        }
        const { bid } = rules.privateDetailsFor?.(
          1,
        ) as BlackMarketPrivateDetails;
        return { inputs, bid };
      };
      const [quiet, loud] = [watch(idle), watch(more)];
      expect(loud).toEqual(quiet);
      bids.add(quiet.bid);
      comparedCount++;
    }
    expect(comparedCount).toBe(80);
    expect(bids.size).toBeGreaterThan(6);
  });

  test("bids by what it sees, not by what is really in there", () => {
    // Two crates that look the same through the crack, but are not.
    const seen = new Map<string, Set<number>>();
    const bidOf = new Map<string, Set<number>>();
    for (const seed of range(1500)) {
      const { rules, createBot } = game.create({
        figureCount: 2,
        random: createRandom(seed),
      });
      const readLog = () => (rules.details as BlackMarketDetails).log;
      let step = 0;
      // Nobody wants the first one, where everybody sees everything.
      while (readLog().length === 0) {
        rules.step(rules.pawns, [done, done], ++step);
      }
      const steer = createBot({
        position: 0,
        strength: "STRONG",
        // Always the same mood, so that only the crate makes a difference.
        random: createRandom(5),
      });
      const own = () =>
        rules.privateDetailsFor?.(0) as BlackMarketPrivateDetails;
      while (!own().isDone) {
        step++;
        rules.step(rules.pawns, [steer(rules.pawns, step), done], step);
      }
      const { shown = [] } = rules.details as BlackMarketDetails;
      const key = `${shown.join()} ${own().glimpse}`;
      const bid = own().bid;
      while (readLog().length === 1) {
        rules.step(rules.pawns, [idle, idle], ++step);
      }
      const sale = readLog().at(-1);
      if (!sale) throw new Error("Nothing was sold");
      seen.set(key, (seen.get(key) ?? new Set()).add(sumUp(sale)));
      bidOf.set(key, (bidOf.get(key) ?? new Set()).add(bid));
    }
    const surprises = [...seen].filter(([, values]) => values.size > 2);
    expect(surprises.length).toBeGreaterThan(20);
    for (const [key] of surprises) expect(bidOf.get(key)?.size, key).toBe(1);
  });

  test("is not beaten by whoever just adds up what they see", () => {
    const count = 400;
    const figureCount = 4;
    let wins = 0;
    for (const seed of range(count)) {
      const { rules, createBot } = game.create({
        figureCount,
        random: createRandom(seed),
      });
      const own = seed % figureCount;
      const bots = range(figureCount).map((position) =>
        createBot({
          position,
          strength: "AVERAGE",
          random: createRandom(5000 + 10 * seed + position),
        }),
      );
      const addUp = (step: number): Input => {
        const { shown = [], opensAt } = rules.details as BlackMarketDetails;
        const { glimpse, bid } = rules.privateDetailsFor?.(
          own,
        ) as BlackMarketPrivateDetails;
        if (!glimpse) return idle;
        const sum = [...shown, glimpse].reduce(
          (all, one) => all + goods[one],
          0,
        );
        const purses = readPurses(rules.details as BlackMarketDetails);
        const wish = Math.max(0, Math.min(purses[own] ?? 0, sum));
        if (step > opensAt + 60) return done;
        return step % 2 === 0 && bid < wish ? more : idle;
      };
      for (let step = 1; !rules.isOver; step++) {
        const inputs = bots.map((steer, position) =>
          position === own ? addUp(step) : steer(rules.pawns, step),
        );
        rules.step(rules.pawns, inputs, step);
      }
      const [best = []] = rules.rank();
      if (best.includes(own)) wins += 1 / best.length;
    }
    // A fair share would be 1.
    expect((wins / count) * figureCount).toBeLessThan(1.35);
  });

  test("does not give a bid away by the time it takes", () => {
    const delays: { low: number[]; high: number[] } = { low: [], high: [] };
    for (const seed of range(500)) {
      const { rules, createBot } = game.create({
        figureCount: 2,
        random: createRandom(seed),
      });
      const steer = createBot({
        position: 0,
        strength: "AVERAGE",
        // Not the one of the crates, or both would draw the same numbers.
        random: createRandom(seed + 50_000),
      });
      for (let step = 1; step < 300; step++) {
        rules.step(rules.pawns, [steer(rules.pawns, step)], step);
        const { hasBid } = rules.details as BlackMarketDetails;
        if (!hasBid[0]) continue;
        const own = rules.privateDetailsFor?.(0) as BlackMarketPrivateDetails;
        (own.bid > 5 ? delays.high : delays.low).push(step);
        break;
      }
    }
    const averageOf = (steps: number[]) =>
      steps.reduce((sum, step) => sum + step, 0) / steps.length;
    expect(delays.low.length).toBeGreaterThan(100);
    expect(delays.high.length).toBeGreaterThan(100);
    const difference = averageOf(delays.high) - averageOf(delays.low);
    expect(Math.abs(difference)).toBeLessThan(5);
  });

  test.each([2, 4, 6])("plays %i against each other", (figureCount) => {
    const count = 240;
    const wins: Record<BotStrength, number> = {
      WEAK: 0,
      AVERAGE: 0,
      STRONG: 0,
    };
    const winsByPlace = range(figureCount).map(() => 0);
    let turnCount = 0;
    for (const seed of range(count)) {
      const { line, log, ranking, seconds } = play(seed, figureCount);
      expect(seconds).toBeGreaterThan(30);
      expect(seconds).toBeLessThan(50);
      const [best = []] = ranking;
      for (const position of best) {
        wins[line[position] as BotStrength] += 1 / best.length;
        winsByPlace[position]! += 1 / best.length;
      }
      const before = readPurses({ figureCount, log: log.slice(0, -1) });
      const leader = before.indexOf(Math.max(...before));
      if (!best.includes(leader)) turnCount++;
    }
    expect(wins.STRONG).toBeGreaterThan(wins.WEAK);
    expect(wins.WEAK).toBeGreaterThan(count / 20);
    // No place is better, not even next to the crate.
    for (const share of winsByPlace) {
      expect((share / count) * figureCount).toBeGreaterThan(0.6);
      expect((share / count) * figureCount).toBeLessThan(1.4);
    }
    // The last crate can still turn everything around.
    expect(turnCount / count).toBeGreaterThan(0.08);
  });
});
