import { describe, expect, test } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { onionTears as game } from "../src/server/minigames/onion-tears.ts";
import { findCryingChance } from "../src/server/minigames/onion-tears-bot.ts";
import {
  countTissues,
  createOnionTearsRules,
  findStage,
  onionTears,
  type OnionTearsDetails,
} from "../src/shared/minigames/onion-tears.ts";
import { idle, stepsPerSecond, type Input } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const shut: Input = { ...idle, jump: true };
const grip: Input = { ...idle, z: 1 };

type Steer = (nextCut: number, step: number) => Input;
const stare: Steer = () => idle;
/** Presses so many steps before or after the knife comes down. */
const pressAt =
  (offset: number): Steer =>
  (nextCut, step) =>
    step === nextCut + offset ? grip : idle;

function startRound(seed = 1) {
  const rules = createOnionTearsRules({
    figureCount: 2,
    random: createRandom(seed),
  });
  let step = 0;
  const pass = (first: Steer = stare, second: Steer = stare) => {
    step++;
    const nextCut = rules.details.cuts.at(-1) ?? 0;
    const inputs = [first(nextCut, step), second(nextCut, step)];
    rules.step(rules.pawns, inputs, step);
  };
  return {
    rules,
    pass,
    get step() {
      return step;
    },
    /** So many slices, counted from now, or fewer if somebody is done before. */
    cut(count: number, first?: Steer, second?: Steer) {
      const { cuts, log } = rules.details;
      const isOver = () => rules.details.log.length > log.length;
      while (!isOver() && rules.details.cuts.length < cuts.length + count) {
        pass(first, second);
      }
    },
    /** Until somebody cannot take it anymore. */
    finish(first?: Steer, second?: Steer) {
      const { length } = rules.details.log;
      while (rules.details.log.length === length) pass(first, second);
      return rules.details.log.at(-1);
    },
    burnOf: (position: number) => rules.privateDetailsFor(position).burn,
  };
}

test("only two can stare at each other", () => {
  const random = createRandom(1);
  expect(() => createOnionTearsRules({ figureCount: 3, random })).toThrow();
});

describe("the knife", () => {
  test("gets faster, but never exactly in time", () => {
    const gaps = range(30).flatMap((seed) => {
      const round = startRound(seed);
      // Whoever is always in time lasts the longest.
      round.finish(pressAt(0), pressAt(0));
      const { cuts } = round.rules.details.log[0] ?? { cuts: [] };
      return [cuts.slice(1).map((cut, index) => cut - (cuts[index] ?? 0))];
    });
    const averageOf = (index: number) => {
      const own = gaps.flatMap((all) => all[index] ?? []);
      return own.reduce((sum, gap) => sum + gap, 0) / own.length;
    };
    expect(averageOf(0)).toBeGreaterThan(averageOf(3) + 4);
    expect(new Set(gaps.map(([first]) => first)).size).toBeGreaterThan(3);
    for (const gap of gaps.flat()) {
      expect(gap).toBeGreaterThanOrEqual(onionTears.fastestCutSteps);
    }
  });

  test("everybody knows when it falls long enough before", () => {
    const round = startRound();
    let known = round.rules.details.cuts;
    for (let count = 0; count < 200 && !round.rules.isOver; count++) {
      round.pass();
      const { cuts, log } = round.rules.details;
      if (log.length > 0) break;
      if (cuts.length > known.length) {
        // Enough to see it, to lift a finger and to be in time.
        expect((cuts.at(-1) ?? 0) - round.step).toBeGreaterThanOrEqual(12);
      }
      known = cuts;
    }
  });

  test("whoever is in time feels less, whoever is not feels more", () => {
    const burnWith = (steer: Steer) => {
      const burns = range(40).map((seed) => {
        const round = startRound(seed);
        round.cut(2, steer);
        return round.burnOf(0);
      });
      return burns.reduce((sum, burn) => sum + burn, 0) / burns.length;
    };
    const { toleranceSteps, cleanFactor, missedFactor } = onionTears;
    const nothing = burnWith(stare);
    expect(burnWith(pressAt(0)) / nothing).toBeCloseTo(cleanFactor, 1);
    expect(burnWith(pressAt(toleranceSteps))).toBe(burnWith(pressAt(0)));
    expect(burnWith(pressAt(-toleranceSteps))).toBe(burnWith(pressAt(0)));
    const missed = burnWith(pressAt(-toleranceSteps - 1));
    expect(missed / nothing).toBeCloseTo(missedFactor, 1);
  });

  test("holding the key down is no way to be in time", () => {
    const round = startRound();
    round.cut(1, () => grip);
    expect(round.rules.privateDetailsFor(0).grip).toBe("MISSED");
    // Without a new press, nothing counts for the next slice either.
    round.cut(1, () => grip);
    expect(round.rules.privateDetailsFor(0).grip).toBe("NONE");
  });
});

describe("an onion", () => {
  test("whoever closes the eyes first loses a tissue", () => {
    const round = startRound();
    round.cut(2);
    const result = round.finish(() => shut);
    expect(result?.endings).toEqual(["CLOSED", "HELD"]);
    expect(countTissues(round.rules.details.log)).toEqual([1, 2]);
    expect(round.rules.isOver).toBe(false);
  });

  test("whoever waits for the tears loses both", () => {
    const round = startRound();
    // One of them is in time with everything, the other one with nothing.
    const result = round.finish(pressAt(0), pressAt(-8));
    expect(result?.endings).toEqual(["HELD", "CRIED"]);
    expect(countTissues(round.rules.details.log)).toEqual([2, 0]);
    for (let count = 0; count < onionTears.finaleSteps; count++) round.pass();
    expect(round.rules.isOver).toBe(true);
    expect(round.rules.rank()).toEqual([[0], [1]]);
  });

  test("if it is too much for both, only the worse one cries", () => {
    const endings = range(80).map(
      (seed) => startRound(seed).finish()?.endings.join() ?? "",
    );
    expect(new Set(endings)).toEqual(new Set(["CRIED,HELD", "HELD,CRIED"]));
  });

  test("two who give up at the same moment both pay", () => {
    const round = startRound();
    round.cut(2);
    const from = round.step;
    const late: Steer = (_, step) => (step >= from + 3 ? shut : idle);
    expect(round.finish(() => shut, late)?.endings).toEqual([
      "CLOSED",
      "CLOSED",
    ]);
    // A bit later, the other one has won already.
    const second = startRound();
    second.cut(2);
    const start = second.step;
    const later: Steer = (_, step) => (step >= start + 5 ? shut : idle);
    expect(second.finish(() => shut, later)?.endings).toEqual([
      "CLOSED",
      "HELD",
    ]);
  });

  test("nobody gives up before the first slice", () => {
    const round = startRound();
    while (round.step < 1 + onionTears.firstCutSteps) round.pass(() => shut);
    expect(round.rules.details.log).toEqual([]);
  });

  test("the next one begins with eyes that are still red", () => {
    const round = startRound();
    round.cut(3);
    const before = round.burnOf(1);
    round.finish(() => shut);
    expect(round.burnOf(1)).toBeCloseTo(before * onionTears.leftover, 1);
    // The knife starts over, too.
    expect(round.rules.details.cuts).toEqual([
      round.step + onionTears.showSteps + onionTears.firstCutSteps,
    ]);
  });
});

describe("a face", () => {
  test("gets worse from slice to slice", () => {
    expect([0, 0.3, 0.55, 0.78, 1].map(findStage)).toEqual([0, 1, 2, 3, 3]);
  });

  test("does not tell exactly how bad it is", () => {
    /** What somebody may feel who looks like this. */
    const burns = new Map<number, number[]>();
    for (const seed of range(200)) {
      const round = startRound(seed);
      while (round.rules.details.log.length === 0) {
        round.cut(1);
        if (round.rules.details.log.length > 0) break;
        const [face] = round.rules.details.faces;
        burns.set(face, [...(burns.get(face) ?? []), round.burnOf(0)]);
      }
    }
    // Somebody who looks worse may well feel better.
    for (const stage of [0, 1, 2]) {
      const [own = [], worse = []] = [burns.get(stage), burns.get(stage + 1)];
      expect(own.length).toBeGreaterThan(20);
      expect(worse.length).toBeGreaterThan(20);
      expect(Math.max(...own) - Math.min(...worse)).toBeGreaterThan(0.08);
    }
  });

  test("stays calm if somebody is good at this, however bad it is", () => {
    const worst = range(60).map((seed) => {
      const round = startRound(seed);
      while (round.rules.details.log.length === 0 && round.burnOf(0) < 0.8) {
        round.pass(pressAt(0), pressAt(0));
        const [face] = round.rules.details.faces;
        if (round.rules.details.log.length === 0) expect(face).toBe(0);
      }
      return round.burnOf(0);
    });
    expect(Math.max(...worst)).toBeGreaterThan(0.8);
  });
});

describe("nobody finds out", () => {
  test("whether a calm face is a lie", () => {
    // The same onion, and both times a calm face. Only one of them is honest.
    const secrets = new Set<string>();
    for (const seed of range(300)) {
      const honest = startRound(seed);
      honest.cut(2);
      const liar = startRound(seed);
      liar.cut(2, pressAt(0));
      if (honest.rules.details.faces[0] !== 0) continue;
      const hear = ({ rules }: typeof honest) =>
        JSON.stringify([
          rules.details,
          rules.pawns,
          rules.privateDetailsFor(1),
        ]);
      expect(hear(liar)).toBe(hear(honest));
      secrets.add(`${liar.burnOf(0)} instead of ${honest.burnOf(0)}`);
    }
    expect(secrets.size).toBeGreaterThan(20);
  });

  test("how bad it is for the other one", () => {
    const round = startRound();
    round.cut(3);
    const { details } = round.rules;
    const text = JSON.stringify(details);
    expect(text).not.toContain(String(round.burnOf(0)));
    expect(Object.keys(details)).toEqual(["opensAt", "cuts", "faces", "log"]);
  });

  test("that somebody has just closed their eyes, until it counts", () => {
    const [open, closing] = [startRound(), startRound()];
    open.cut(2);
    closing.cut(2);
    open.pass();
    closing.pass(() => shut);
    expect(closing.rules.details).toEqual(open.rules.details);
  });
});

describe("a bot", () => {
  function play(seed: number, line: readonly BotStrength[]) {
    const { rules, createBot } = game.create({
      figureCount: 2,
      random: createRandom(seed),
    });
    const bots = line.map((strength, position) =>
      createBot({
        position,
        strength,
        random: createRandom(1000 * seed + position + 77),
      }),
    );
    let step = 0;
    while (!rules.isOver) {
      step++;
      const inputs = bots.map((steer) => steer(rules.pawns, step));
      rules.step(rules.pawns, inputs, step);
    }
    const { log } = rules.details as OnionTearsDetails;
    return { seconds: step / stepsPerSecond, ranking: rules.rank(), log };
  }

  test("does the same whatever the other one hides behind a calm face", () => {
    let comparedCount = 0;
    for (const seed of range(200)) {
      /** What it does as long as both rivals look the same. */
      const watch = (rival: Steer) => {
        const { rules, createBot } = game.create({
          figureCount: 2,
          random: createRandom(seed),
        });
        const steer = createBot({
          position: 1,
          strength: "STRONG",
          random: createRandom(seed + 9000),
        });
        const seen: string[] = [];
        const inputs: Input[] = [];
        for (let step = 1; step <= 75; step++) {
          const details = rules.details as OnionTearsDetails;
          seen.push(JSON.stringify(details));
          const input = steer(rules.pawns, step);
          inputs.push(input);
          const nextCut = details.cuts.at(-1) ?? 0;
          rules.step(rules.pawns, [rival(nextCut, step), input], step);
        }
        return { seen, inputs };
      };
      const [honest, liar] = [watch(stare), watch(pressAt(0))];
      const difference = honest.seen.findIndex(
        (text, index) => text !== liar.seen[index],
      );
      const end = difference < 0 ? honest.seen.length : difference;
      expect(liar.inputs.slice(0, end)).toEqual(honest.inputs.slice(0, end));
      if (end > 40) comparedCount++;
    }
    expect(comparedCount).toBeGreaterThan(80);
  });

  test("knows how likely the next slice is one too many", () => {
    expect(findCryingChance(0.3, 2, "NONE")).toBe(0);
    expect(findCryingChance(0.99, 5, "NONE")).toBe(1);
    const risky = findCryingChance(0.8, 3, "NONE");
    expect(risky).toBeGreaterThan(0.1);
    expect(risky).toBeLessThan(0.9);
    expect(findCryingChance(0.8, 3, "CLEAN")).toBeLessThan(risky);
    expect(findCryingChance(0.8, 3, "MISSED")).toBeGreaterThan(risky);
  });

  test("stares for about ten seconds, and neither side is better", () => {
    const count = 300;
    const wins = [0, 0];
    let [seconds, cried, closed, ties] = [0, 0, 0, 0];
    for (const seed of range(count)) {
      const round = play(seed, ["AVERAGE", "AVERAGE"]);
      seconds += round.seconds;
      const [best = []] = round.ranking;
      if (best.length === 2) ties++;
      else wins[best[0] ?? 0]!++;
      for (const { endings } of round.log) {
        if (endings.includes("CRIED")) cried++;
        else closed++;
      }
      expect(round.seconds).toBeLessThan(20);
    }
    expect(seconds / count).toBeGreaterThan(8);
    expect(seconds / count).toBeLessThan(12.5);
    // Both ways to lose really happen.
    expect(cried / (cried + closed)).toBeGreaterThan(0.25);
    expect(cried / (cried + closed)).toBeLessThan(0.75);
    expect(ties / count).toBeLessThan(0.05);
    for (const own of wins) expect(own / count).toBeGreaterThan(0.4);
  });

  test("beats whoever only ever does the same", () => {
    const tricks: Record<string, Steer> = {
      nothing: stare,
      "always shut": () => shut,
      "always pressed": () => grip,
      mashing: (_, step) => (step % 6 < 2 ? grip : idle),
    };
    for (const [name, trick] of Object.entries(tricks)) {
      const wins = range(150).filter((seed) => {
        const { rules, createBot } = game.create({
          figureCount: 2,
          random: createRandom(seed),
        });
        const steer = createBot({
          position: 1,
          strength: "AVERAGE",
          random: createRandom(seed + 700),
        });
        for (let step = 1; !rules.isOver; step++) {
          const { cuts } = rules.details as OnionTearsDetails;
          const input = trick(cuts.at(-1) ?? 0, step);
          rules.step(rules.pawns, [input, steer(rules.pawns, step)], step);
        }
        return rules.rank()[0]?.[0] === 0;
      }).length;
      expect(wins / 150, name).toBeLessThan(0.3);
    }
  });

  test("a stronger one wins more often", () => {
    const winsOf = (strength: BotStrength, rival: BotStrength) =>
      range(200).filter((seed) => {
        const isFirst = seed % 2 === 0;
        const line = isFirst ? [strength, rival] : [rival, strength];
        const { ranking } = play(seed, line);
        return ranking.length === 2 && ranking[0]?.[0] === (isFirst ? 0 : 1);
      }).length;
    expect(winsOf("STRONG", "WEAK")).toBeGreaterThan(
      2 * winsOf("WEAK", "STRONG"),
    );
    expect(winsOf("AVERAGE", "WEAK")).toBeGreaterThan(
      winsOf("WEAK", "AVERAGE"),
    );
  });
});
