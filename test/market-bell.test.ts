import { describe, expect, test } from "vitest";
import {
  countPoints,
  createMarketBellRules,
  marketBell,
  type MarketBellEvent,
  moveAtMarketBell,
} from "../src/shared/minigames/market-bell.ts";
import {
  hasFallen,
  idle,
  type Input,
  type Pawn,
  stepMs,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { range } from "./duel.ts";
import { badConnection, type Conditions, World } from "./network.ts";

type Press = Partial<Input> | undefined;
const strike: Press = { jump: true };

function startDuel(seed = 1) {
  const rules = createMarketBellRules({
    figureCount: 2,
    random: createRandom(seed),
  });
  let pawns = rules.pawns;
  let step = 0;
  const log = () => rules.details.log;
  const duel = {
    rules,
    log,
    now: () => step,
    pawns: () => pawns,
    pass(count = 1, inputs: readonly Press[] = []) {
      for (; count > 0; count--) {
        const complete = [0, 1].map((at) => ({ ...idle, ...inputs[at] }));
        pawns = rules.step(pawns, complete, ++step);
      }
    },
    /** Until something new is in the log, which is returned. */
    passUntilNews(inputs: readonly Press[] = []): MarketBellEvent {
      const known = log().length;
      while (log().length === known) {
        if (step > 60 * stepsPerSecond) throw new Error("This never happens");
        duel.pass(1, inputs);
      }
      return log().at(-1) as MarketBellEvent;
    },
    /** Until this can be heard. Meanwhile, nobody does anything. */
    passUntilSignal(isWanted: (signal: string) => boolean): number {
      for (;;) {
        const event = duel.passUntilNews();
        if ("signal" in event && isWanted(event.signal)) return event.step;
      }
    },
  };
  return duel;
}

const isBell = (signal: string) => signal === "BELL";
const isFake = (signal: string) => signal !== "BELL";

/** A seed whose first round has a false signal, and one where it has none. */
const [withFake, withoutFake] = [isFake, isBell].map((isWanted) =>
  range(50).find((seed) => {
    const event = startDuel(seed).passUntilNews();
    return "signal" in event && isWanted(event.signal);
  }),
) as [number, number];

describe("the signals", () => {
  test("are not known before they sound", () => {
    for (const seed of range(20)) {
      const duel = startDuel(seed);
      while (!duel.rules.isOver) {
        duel.pass();
        // Whatever is in here gets to every page. There must not be more.
        expect(Object.keys(duel.rules.details)).toEqual(["log"]);
        for (const { step } of duel.log()) {
          expect(step).toBeLessThanOrEqual(duel.now());
        }
      }
    }
  });

  test("come at uneven times, the real one after up to two false ones", () => {
    const waits = new Set<number>();
    const fakeCounts = new Set<number>();
    const sounds = new Set<string>();
    for (const seed of range(120)) {
      const duel = startDuel(seed);
      const bell = duel.passUntilSignal(isBell);
      const signals = duel
        .log()
        .flatMap((event) => ("signal" in event ? [event] : []));
      for (const { signal } of signals) sounds.add(signal);
      signals.forEach(({ step }, index) => {
        const before = signals[index - 1];
        const { least, most } = before ? marketBell.gap : marketBell.silence;
        const wait = step - (before?.step ?? 0);
        expect(wait).toBeGreaterThanOrEqual(Math.floor(least));
        expect(wait).toBeLessThanOrEqual(Math.ceil(most) + 1);
      });
      waits.add(bell);
      fakeCounts.add(signals.length - 1);
    }
    expect(waits.size).toBeGreaterThan(40);
    // The first round is the same for everybody: one false signal, and the bell.
    expect(fakeCounts).toEqual(new Set([1]));
    expect(sounds).toEqual(new Set(["BELL", "PAN", "HORN"]));
  });

  test("get more misleading once the next point can end it", () => {
    const counts = { usual: new Set<number>(), decisive: new Set<number>() };
    for (const seed of range(150)) {
      const duel = startDuel(seed);
      for (const round of range(3)) {
        const { length } = duel.log();
        duel.passUntilSignal(isBell);
        const heard = duel
          .log()
          .slice(length)
          .filter((one) => "signal" in one);
        if (round === 1) counts.usual.add(heard.length - 1);
        if (round === 2) counts.decisive.add(heard.length - 1);
        duel.pass(8);
        duel.pass(1, [strike]);
      }
    }
    expect(counts.usual).toEqual(new Set([0, 1, 2]));
    expect(counts.decisive).toEqual(new Set([1, 2, 3]));
  });
});

describe("a round", () => {
  test("belongs to whoever strikes first once the bell rings", () => {
    const duel = startDuel(withFake);
    const bell = duel.passUntilSignal(isBell);
    duel.pass(8);
    duel.pass(1, [undefined, strike]);
    expect(duel.log().at(-1)).toEqual({
      step: bell + 9,
      reason: "FASTER",
      winner: 1,
      milliseconds: 300,
    });
    expect(countPoints(duel.log())).toEqual([0, 1]);
    // The blow lands, and the other one flies off.
    const [loser, winner] = duel.pawns() as [Pawn, Pawn];
    expect(loser.staggerSteps).toBeGreaterThan(0);
    expect(loser.velocityX).toBeLessThan(0);
    expect(winner.shoveCoolDownSteps).toBeGreaterThan(0);
    expect(winner.staggerSteps).toBe(0);
  });

  test("is lost by whoever falls for something else", () => {
    const duel = startDuel(withFake);
    duel.passUntilSignal(isFake);
    duel.pass(9);
    duel.pass(1, [strike]);
    // The other one gets the chance to make the same mistake.
    expect(duel.passUntilNews()).toMatchObject({ reason: "FOOLED", winner: 1 });
    expect(countPoints(duel.log())).toEqual([0, 1]);
  });

  test("is also lost by whoever strikes for no reason", () => {
    const duel = startDuel(withFake);
    duel.pass(1, [undefined, strike]);
    expect(duel.passUntilNews()).toMatchObject({ reason: "FOOLED", winner: 0 });
    // Nobody heard anything in this round, not even a pan.
    expect(duel.log()).toHaveLength(1);
  });

  test("helps nobody if both fall for the same thing", () => {
    const duel = startDuel(withFake);
    duel.passUntilSignal(isFake);
    duel.pass(9);
    duel.pass(1, [strike]);
    duel.pass(4, [strike]);
    duel.pass(1, [strike, strike]);
    expect(duel.log().at(-1)).toMatchObject({ reason: "BOTH_FOOLED" });
    expect(countPoints(duel.log())).toEqual([0, 0]);
  });

  test("cannot be won by guessing when the bell will ring", () => {
    const duel = startDuel(withoutFake);
    duel.passUntilSignal(isBell);
    duel.pass(1);
    duel.pass(1, [strike]);
    expect(duel.passUntilNews()).toMatchObject({ reason: "FOOLED", winner: 1 });
  });

  test("goes to nobody if both are equally fast, or asleep", () => {
    const duel = startDuel(withoutFake);
    duel.passUntilSignal(isBell);
    duel.pass(8);
    duel.pass(1, [strike, strike]);
    expect(duel.log().at(-1)).toMatchObject({ reason: "TIE" });
    const sleepy = startDuel(withoutFake);
    sleepy.passUntilSignal(isBell);
    expect(sleepy.passUntilNews()).toMatchObject({ reason: "ASLEEP" });
  });

  test("needs a new press, and none from the break before it", () => {
    const duel = startDuel(withoutFake);
    duel.passUntilSignal(isBell);
    duel.pass(8);
    duel.pass(1, [strike]);
    duel.pass(3);
    // Hammering on the key after the blow costs nothing.
    duel.pass(2, [strike, strike]);
    duel.pass(2);
    // Whoever holds it down does not strike once the round begins.
    const event = duel.passUntilNews([strike]);
    expect(event).toHaveProperty("signal");
  });

  test("brings both back to their places before the next one begins", () => {
    const duel = startDuel(withoutFake);
    const [left, right] = duel.rules.pawns as [Pawn, Pawn];
    duel.passUntilSignal(isBell);
    duel.pass(8);
    duel.pass(1, [undefined, strike]);
    duel.pass(5);
    expect(duel.pawns()[0]?.x).toBeLessThan(left.x - 0.4);
    duel.pass(marketBell.breakLength - 5);
    duel.pawns().forEach((pawn, position) => {
      const home = position === 0 ? left : right;
      expect(Math.abs(pawn.x - home.x)).toBeLessThan(0.05);
      expect(pawn.facingX).toBe(home.facingX);
      expect(hasFallen(pawn)).toBe(false);
    });
  });
});

describe("the duel ends", () => {
  /** Strikes as the first one after every bell, or for everything. */
  const strikeAfter = (
    duel: ReturnType<typeof startDuel>,
    position: number,
  ) => {
    duel.passUntilSignal(isBell);
    duel.pass(8);
    duel.pass(1, position === 0 ? [strike] : [undefined, strike]);
  };

  test("with the third point, and leaves a moment to enjoy it", () => {
    const duel = startDuel(3);
    for (const winner of [0, 1, 0, 1, 1]) {
      expect(duel.rules.isOver).toBe(false);
      strikeAfter(duel, winner);
    }
    expect(countPoints(duel.log())).toEqual([2, 3]);
    expect(duel.rules.isOver).toBe(false);
    const { length } = duel.log();
    duel.pass(marketBell.finaleLength);
    expect(duel.rules.isOver).toBe(true);
    expect(duel.rules.rank()).toEqual([[1], [0]]);
    duel.pass(5 * stepsPerSecond, [strike]);
    // After that, everything stays quiet.
    expect(duel.log()).toHaveLength(length);
  });

  test("by lot if nobody ever strikes, but soon", () => {
    const winners = range(40).map((seed) => {
      const duel = startDuel(seed);
      while (!duel.rules.isOver) duel.pass();
      expect(duel.log().at(-1)).toMatchObject({ reason: "LOT" });
      expect(duel.now()).toBeLessThan(26 * stepsPerSecond);
      return duel.rules.rank()[0]?.[0];
    });
    expect(new Set(winners)).toEqual(new Set([0, 1]));
  });

  test("after nine rounds, and always with a winner", () => {
    const duel = startDuel(6);
    let isDown = false;
    while (!duel.rules.isOver) {
      isDown = !isDown;
      duel.pass(1, isDown ? [strike, strike] : []);
    }
    const reasons = duel
      .log()
      .flatMap((event) => ("reason" in event ? [event.reason] : []));
    expect(reasons).toHaveLength(marketBell.mostRounds + 1);
    expect(reasons.at(-1)).toBe("LOT");
    expect(duel.rules.rank()).toHaveLength(2);
  });
});

test("points only count for whoever has already seen them", () => {
  const log: MarketBellEvent[] = [
    { step: 40, signal: "BELL" },
    { step: 50, reason: "FASTER", winner: 1, milliseconds: 300 },
    { step: 120, reason: "FOOLED", winner: 0 },
  ];
  expect(countPoints(log, 49.9)).toEqual([0, 0]);
  expect(countPoints(log, 60)).toEqual([0, 1]);
  expect(countPoints(log)).toEqual([1, 1]);
});

describe("with a slow connection", () => {
  test("whoever was faster wins, no matter whose input arrives first", () => {
    const duel = startDuel(withoutFake);
    const bell = duel.passUntilSignal(isBell);
    // The second one sees everything ten steps late.
    const lag = 10;
    const passWithLag = (first: Press, second: Press) => {
      const now = duel.now() + 1;
      duel.pass(1, [
        { ...first, seenStep: now },
        { ...second, seenStep: now - lag },
      ]);
    };
    for (let step = 1; step < 9; step++) passWithLag(undefined, undefined);
    passWithLag(strike, undefined);
    // Nobody knows yet whether that was fast enough.
    expect(duel.log().at(-1)).toHaveProperty("signal");
    while (duel.now() < bell + lag + 7) passWithLag(undefined, undefined);
    passWithLag(undefined, strike);
    expect(duel.log().at(-1)).toMatchObject({
      reason: "FASTER",
      winner: 1,
      milliseconds: Math.round(8 * stepMs),
    });
  });

  test("nobody waits for a page that does not answer anymore", () => {
    const duel = startDuel(withoutFake);
    duel.passUntilSignal(isBell);
    duel.pass(8, [undefined, { seenStep: 1 }]);
    duel.pass(1, [strike, { seenStep: 1 }]);
    expect(duel.log().at(-1)).toHaveProperty("signal");
    // The room does not repeat old inputs forever.
    duel.pass(1);
    expect(duel.log().at(-1)).toMatchObject({ reason: "FASTER", winner: 0 });
  });

  const goodConnection: Conditions = {
    delayMs: 8,
    jitterMs: 3,
    slowShare: 0,
    slowMs: 0,
  };
  const slowConnection: Conditions = { ...badConnection, slowShare: 0 };

  /**
   * Two people who need this long to react once something is on their screen.
   * They only know what their page shows, and their inputs travel as in reality.
   */
  function playOverNetwork(
    seed: number,
    reactions: readonly [number, number],
    second = slowConnection,
  ) {
    const rules = createMarketBellRules({
      figureCount: 2,
      random: createRandom(seed),
    });
    const world = new World({
      starts: [0, 1].map(() => ({ x: 0, z: 0 })),
      arena: { server: rules.step, page: () => moveAtMarketBell },
      conditions: [goodConnection, second],
      seed,
    });
    /** When which bell became visible, by the player. */
    const sightings = [0, 1].map(() => new Map<number, number>());
    world.onFrame = (player) => {
      const { others = 0 } = world.pages[player]?.mirror.visibleSteps ?? {};
      for (const event of rules.details.log) {
        const seen = sightings[player];
        if (!("signal" in event) || event.signal !== "BELL") continue;
        if (event.step > others || seen?.has(event.step)) continue;
        seen?.set(event.step, world.now);
      }
    };
    world.readInput = (player, now) => {
      const seenAt = [...(sightings[player]?.values() ?? [])].at(-1);
      const pressedAt = (seenAt ?? Infinity) + (reactions[player] ?? 0);
      const isDown = now >= pressedAt && now < pressedAt + 80;
      return isDown ? { ...idle, jump: true, pressedAt } : idle;
    };
    while (!rules.isOver) world.run(100);
    return rules.details.log.flatMap((event) =>
      "winner" in event ? [event] : [],
    );
  }

  test("the slower connection wins every round with the faster reaction", () => {
    const measured: number[] = [];
    for (const seed of range(12)) {
      for (const result of playOverNetwork(seed, [340, 280])) {
        expect(result).toMatchObject({ reason: "FASTER", winner: 1 });
        if (result.reason === "FASTER") measured.push(result.milliseconds);
      }
    }
    expect(measured.length).toBeGreaterThanOrEqual(24);
    // What the server measures is what they really needed.
    for (const milliseconds of measured) {
      expect(milliseconds).toBeGreaterThan(280 - 25);
      expect(milliseconds).toBeLessThan(280 + 35);
    }
  });

  test("even with one that falters, luck rarely beats a faster reaction", () => {
    const rounds = range(40).flatMap((seed) =>
      playOverNetwork(seed, [350, 280], badConnection),
    );
    const wins = rounds.filter(({ winner }) => winner === 1);
    expect(wins.length / rounds.length).toBeGreaterThan(0.93);
    const sum = wins.reduce(
      (total, win) => total + (win.reason === "FASTER" ? win.milliseconds : 0),
      0,
    );
    expect(sum / wins.length).toBeGreaterThan(265);
    expect(sum / wins.length).toBeLessThan(310);
  });

  test("the slower connection is no advantage, either", () => {
    for (const seed of range(12)) {
      for (const result of playOverNetwork(seed, [280, 340])) {
        expect(result).toMatchObject({ reason: "FASTER", winner: 0 });
      }
    }
    // Equally fast, so luck decides, and not the connection.
    const winners = range(40).flatMap((seed) =>
      playOverNetwork(seed + 100, [300, 300]).map(({ winner }) => winner),
    );
    const share = winners.filter((winner) => winner === 1).length;
    expect(share / winners.length).toBeGreaterThan(0.3);
    expect(share / winners.length).toBeLessThan(0.7);
  });
});

test("only two can wait for it", () => {
  const random = createRandom(1);
  expect(() => createMarketBellRules({ figureCount: 4, random })).toThrow();
});
