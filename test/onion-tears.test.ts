import { describe, expect, test } from "vitest";
import { onionTears as game } from "../src/server/minigames/onion-tears.ts";
import type { Autopilot } from "../src/server/room.ts";
import {
  countTears,
  createOnionTearsRules,
  type Ending,
  findMargin,
  judgeSlice,
  onionTears,
  type OnionTearsDetails,
} from "../src/shared/minigames/onion-tears.ts";
import type { Pair } from "../src/shared/minigames/duel.ts";
import { idle, type Input, stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { comparePair, playDuel, range } from "./duel.ts";

/** Hundreds of duels take a while on a busy computer. */
const shut: Input = { ...idle, jump: true };
const never = Infinity;

/** A round in which both close their eyes so many steps before every knife. */
function startRound(seed = 1, practiceCount: number = 0) {
  const start = { figureCount: 2, random: createRandom(seed) };
  const rules = createOnionTearsRules(start, practiceCount);
  let step = 0;
  /**
   * @param margins In steps before the knife.
   * @param delays How long after they saw something, their inputs arrive.
   */
  function cut(margins: Pair<number>, delays: Pair<number> = [0, 0]) {
    const { length } = rules.details.log;
    while (rules.details.log.length === length) {
      step++;
      const { cutAt } = rules.details.cut;
      const inputs = margins.map((margin, position): Input => {
        const seenStep = step - (delays[position] ?? 0);
        const isDown = seenStep >= cutAt - margin && seenStep < cutAt + 30;
        return { ...(isDown ? shut : idle), seenStep };
      });
      rules.step(rules.pawns, inputs, step);
    }
    return rules.details.log.at(-1);
  }
  return { rules, cut };
}

describe("a slice", () => {
  const judge = (first: number, second: number) =>
    judgeSlice({ cutAt: 100, closedAt: [first, second] });

  test.each<[number, number, Pair<Ending>]>([
    // Whoever is the first one is the coward.
    [80, 95, ["COWARD", "BRAVE"]],
    [99, 92, ["BRAVE", "COWARD"]],
    // Too late or never is worse than any coward.
    [80, 110, ["BRAVE", "LATE"]],
    [-1, 60, ["LATE", "BRAVE"]],
    [-1, 104, ["LATE", "LATE"]],
    // As close as nobody could tell.
    [95, 95.5, ["BRAVE", "BRAVE"]],
    // The knife is quick, so a moment too late still counts.
    [101.5, 97, ["BRAVE", "COWARD"]],
  ])("closed at %d and %d ends with %o", (first, second, endings) => {
    expect(judge(first, second)).toEqual(endings);
  });

  test("says how long before the knife somebody closed their eyes", () => {
    const slice = { cutAt: 100, closedAt: [91, 103] as const };
    expect(findMargin(slice, 0)).toBe(9);
    expect(findMargin(slice, 1)).toBeUndefined();
    expect(findMargin({ cutAt: 100, closedAt: [101, 5] }, 0)).toBe(0);
  });

  test("goes to whoever saw the knife closer, however slow the connection", () => {
    const round = startRound();
    expect(round.cut([4, 8], [14, 0])?.endings).toEqual(["BRAVE", "COWARD"]);
    const other = startRound();
    expect(other.cut([4, 4], [0, 12])?.endings).toEqual(["BRAVE", "BRAVE"]);
  });

  test("does not wait forever for somebody who sees nothing anymore", () => {
    const { rules } = startRound();
    const { cutAt } = rules.details.cut;
    const lost: Input = { ...idle, seenStep: 3 };
    let step = 0;
    while (rules.details.log.length === 0) {
      rules.step(rules.pawns, [shut, lost], ++step);
    }
    const { tolerance, longestDelay } = onionTears;
    expect(step).toBeLessThanOrEqual(cutAt + tolerance + longestDelay + 1);
  });

  test("a key that is still down from before does not count", () => {
    const { rules, cut } = startRound();
    cut([5, 5]);
    let step = rules.details.log[0]?.step ?? 0;
    while (rules.details.log.length === 1) {
      rules.step(rules.pawns, [shut, idle], ++step);
    }
    // It was pressed before this slice was there, and never again.
    expect(rules.details.log[1]?.endings).toEqual(["LATE", "LATE"]);
  });
});

describe("a duel", () => {
  test("ends with the third tear, and the last ones may fall", () => {
    const { rules, cut } = startRound();
    cut([20, 5]);
    cut([5, 20]);
    cut([20, 5]);
    expect(countTears(rules.details.log)).toEqual([2, 1]);
    cut([5, 20]);
    expect(countTears(rules.details.log)).toEqual([2, 2]);
    // One tear more for both would help nobody.
    cut([-9, -9]);
    expect(countTears(rules.details.log)).toEqual([2, 2]);
    expect(rules.details.winner).toBeUndefined();
    cut([-9, 20]);
    const { step = 0 } = rules.details.log.at(-1) ?? {};
    expect(countTears(rules.details.log)).toEqual([3, 2]);
    expect(rules.details.winner).toBe(1);
    for (let after = 1; after < onionTears.finaleSteps; after++) {
      rules.step(rules.pawns, [idle, idle], step + after);
      expect(rules.isOver).toBe(false);
    }
    rules.step(rules.pawns, [idle, idle], step + onionTears.finaleSteps);
    expect(rules.isOver).toBe(true);
    expect(rules.rank()).toEqual([[1], [0]]);
  });

  test("begins with slices that do not count", () => {
    const { rules, cut } = startRound(1, onionTears.practiceCount);
    for (const _ of range(onionTears.practiceCount)) {
      expect(cut([-9, 20])).toMatchObject({
        isPractice: true,
        endings: ["LATE", "BRAVE"],
      });
    }
    expect(countTears(rules.details.log)).toEqual([0, 0]);
    expect(cut([-9, 20])?.isPractice).toBe(false);
    expect(countTears(rules.details.log)).toEqual([1, 0]);
  });

  test("comes to an end even if both are always equal", () => {
    const { rules, cut } = startRound();
    cut([20, 5]);
    for (const _ of range(onionTears.mostSlices - 1)) cut([6, 6]);
    expect(rules.rank()).toEqual([[1], [0]]);
    // With as many tears, it is a lot, and nobody is always the lucky one.
    const winners = range(12).map((seed) => {
      const even = startRound(seed);
      for (const _ of range(onionTears.mostSlices)) even.cut([-9, -9]);
      return even.rules.details.winner;
    });
    expect(new Set(winners)).toEqual(new Set([0, 1]));
  });

  test("every knife is announced, and hardly two of them alike", () => {
    const paces = new Set<number>();
    for (const seed of range(40)) {
      const { rules, cut } = startRound(seed, 1);
      for (const number of range(5)) {
        const { opensAt, ringAt, cutAt } = rules.details.cut;
        expect(ringAt - opensAt).toBeGreaterThanOrEqual(24);
        const pace = cutAt - ringAt;
        // Whoever hesitates still has a chance.
        expect(pace).toBeGreaterThanOrEqual(stepsPerSecond);
        // Whoever sees it for the first time has the most time.
        if (number === 1) expect(pace).toBeGreaterThan(1.8 * stepsPerSecond);
        if (number === 0) expect(pace).toBe(onionTears.practiceRing);
        else paces.add(pace);
        cut([6, 6]);
      }
    }
    expect(paces.size).toBeGreaterThan(12);
  });
});

/** Does the same for every slice, whatever happens. */
const follow =
  (press: (details: OnionTearsDetails, step: number) => boolean) =>
  (readDetails: () => OnionTearsDetails): Autopilot =>
  (_, step) => {
    const details = readDetails();
    const isOpen = step >= details.cut.opensAt;
    return isOpen && press(details, step) ? shut : idle;
  };

describe("bots", () => {
  /** How often a trick beats an average bot. */
  function playTrick(trick: ReturnType<typeof follow>, count = 120): number {
    const wins = range(count).filter((seed) => {
      const { rules, createBot } = game.create({
        figureCount: 2,
        random: createRandom(seed),
      });
      const own = trick(() => rules.details as OnionTearsDetails);
      const random = createRandom(seed + 5000);
      const bot = createBot({ position: 1, strength: "AVERAGE", random });
      for (let step = 1; !rules.isOver; step++) {
        const inputs = [own(rules.pawns, step), bot(rules.pawns, step)];
        rules.step(rules.pawns, inputs, step);
      }
      return rules.rank()[0]?.join() === "0";
    });
    return wins.length / count;
  }

  test("beat whoever only ever does the same", () => {
    const tricks = {
      never: follow(() => false),
      "at once": follow(() => true),
      mashing: follow((_, step) => step % 6 < 3),
      "with the ring": follow(({ cut }, step) => step >= cut.ringAt),
      "after a while": follow(({ cut }, step) => step >= cut.opensAt + 36),
    };
    for (const [name, trick] of Object.entries(tricks)) {
      expect(playTrick(trick), name).toBeLessThan(0.3);
    }
  });

  test("lose about every other duel against somebody with a little practice", () => {
    /** Somebody who aims at a quarter of a second, and is never quite right. */
    let playerSeed = 77;
    const player = (readDetails: () => OnionTearsDetails): Autopilot => {
      const random = createRandom(playerSeed++);
      let slice = -1;
      let closesAt = never;
      return (_, step) => {
        const { cut, log } = readDetails();
        if (slice !== log.length) {
          slice = log.length;
          closesAt = cut.cutAt - 7 + 9 * (random() + random() - 1);
        }
        return step >= closesAt && step < closesAt + 4 ? shut : idle;
      };
    };
    const share = playTrick(player, 300);
    expect(share).toBeGreaterThan(0.35);
    expect(share).toBeLessThan(0.65);
  });

  test("are fair on both sides, and long enough for a duel", () => {
    const even = comparePair(game, 300, ["AVERAGE", "AVERAGE"]);
    expect(even.winShare).toBeGreaterThan(0.4);
    expect(even.winShare).toBeLessThan(0.6);
    expect(even.drawCount).toBe(0);
    expect(even.averageSeconds).toBeGreaterThan(25);
    expect(even.averageSeconds).toBeLessThan(34);
    expect(even.shortestSeconds).toBeGreaterThan(17);
    expect(even.longestSeconds).toBeLessThan(55);
  });

  test("a stronger one wins more often", () => {
    const { winShare } = comparePair(game, 150, ["STRONG", "WEAK"]);
    expect(winShare).toBeGreaterThan(0.7);
    const { winShare: weaker } = comparePair(game, 150, ["WEAK", "AVERAGE"]);
    expect(weaker).toBeGreaterThan(0.12);
  });

  test("sometimes dare too much, or nobody would ever cry", () => {
    const endings = range(80).flatMap((seed) => {
      const { details } = playDuel(game, seed, ["AVERAGE", "AVERAGE"]);
      return (details as OnionTearsDetails).log.flatMap((one) => one.endings);
    });
    const late = endings.filter((ending) => ending === "LATE").length;
    expect(late / endings.length).toBeGreaterThan(0.03);
    expect(late / endings.length).toBeLessThan(0.2);
  });
});
