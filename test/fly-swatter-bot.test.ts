import { describe, expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { flySwatter } from "../src/server/minigames/fly-swatter.ts";
import {
  type Cake,
  countPoints,
  type FlySwatterDetails,
  readSwatter,
} from "../src/shared/minigames/fly-swatter.ts";
import { idle } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { range } from "./bots.ts";
import {
  expectFairPlaces,
  expectStrengthToCount,
  findShareOfTurns,
  playCrowd,
  playCrowds,
} from "./crowd.ts";
import { createPerson, type Habits, thirdTime } from "./fly-hunter.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";

vi.setConfig({ testTimeout: 60_000 });

const equals = (count: number) =>
  range(count).map((): BotStrength => "AVERAGE");

test.each([2, 4, 6])("everybody gets something to hit (%i)", (count) => {
  const outcomes = { HIT: 0, MISS: 0, BLOCKED: 0, STUNG: 0 };
  let draws = 0;
  const games = 24;
  for (const seed of range(games)) {
    const { rules, states } = playCrowd(flySwatter, seed + 1, equals(count));
    const details = rules.details as FlySwatterDetails;
    const points = range(count).map((position) =>
      countPoints(details, position),
    );
    expect(Math.min(...points)).toBeGreaterThan(0);
    if ((rules.rank()[0]?.length ?? 0) > 1) draws++;
    states.slice(1).forEach((pawns, index) => {
      pawns.forEach((pawn, position) => {
        const { outcome } = readSwatter(pawn);
        const before = states[index]?.[position];
        if (!outcome || !before || readSwatter(before).outcome) return;
        outcomes[outcome]++;
      });
    });
  }
  const each = (total: number) => total / games / count;
  expect(each(outcomes.HIT)).toBeGreaterThan(3.5);
  // Everything else happens as well, but nobody is busy with it all the time.
  expect(each(outcomes.MISS)).toBeGreaterThan(1);
  expect(each(outcomes.MISS)).toBeLessThan(6);
  expect(each(outcomes.STUNG)).toBeGreaterThan(0.25);
  expect(each(outcomes.STUNG)).toBeLessThan(2.5);
  expect(each(outcomes.BLOCKED)).toBeLessThan(4);
  expect(draws).toBeLessThan(games / 3);
});

test.each([4, 6])("no place around the cake is better (%i)", (count) => {
  expectFairPlaces(flySwatter, count);
});

test("strength counts, and it stays open until the swarm has come", () => {
  expectStrengthToCount(flySwatter);
  expect(findShareOfTurns(playCrowds(flySwatter, 30))).toBeGreaterThan(0.12);
});

/** How often somebody wins against average bots, from 0 to 1. */
function findShare(count: number, createTrick: (seed: number) => Trick) {
  const games = 60;
  let wins = 0;
  for (const seed of range(games)) {
    const position = seed % count;
    const tricks = { [position]: createTrick(seed) };
    const { rules } = playWithBots(flySwatter, seed + 1, equals(count), tricks);
    const [winners = []] = rules.rank();
    if (winners.includes(position)) wins += 1 / winners.length;
  }
  return wins / games;
}

const play =
  (count: number, habits: Habits) =>
  (seed: number): Trick =>
  (rules) => {
    const { cake } = rules as typeof rules & { cake: Cake };
    return createPerson(cake, seed % count, createRandom(7000 + seed), habits);
  };

describe("somebody at the keyboard", () => {
  test.each([4, 6])("has the same chance as a bot (%i)", (count) => {
    const share = findShare(count, play(count, thirdTime));
    expect(share).toBeGreaterThan(0.7 / count);
    expect(share).toBeLessThan(2.4 / count);
  });

  test("wins now and then in the very first game", () => {
    const beginner: Habits = {
      reaction: 14,
      errs: 0.14,
      overlooks: 0.4,
      trust: 0.75,
    };
    expect(findShare(4, play(4, beginner))).toBeGreaterThan(0.05);
  });

  test.each([
    { name: "does nothing", input: () => idle },
    {
      name: "hammers the key",
      input: (step: number) => ({ ...idle, jump: step % 4 < 2 }),
    },
    {
      name: "strikes wildly",
      input: (step: number) => ({
        ...idle,
        x: Math.floor(step / 20) % 2 ? 1 : -1,
        z: Math.floor(step / 9) % 2 ? 1 : -1,
        jump: step % 4 < 2,
      }),
    },
  ])("loses who $name", ({ input }) => {
    expect(findShare(4, () => () => (_, step) => input(step))).toBe(0);
  });
});
