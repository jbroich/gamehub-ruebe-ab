import { expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { ratRace } from "../src/server/minigames/rat-race.ts";
import type { Yard } from "../src/shared/minigames/rat-race.ts";
import type { MinigameRules } from "../src/shared/minigames/rules.ts";
import { idle } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import {
  countWins,
  mixStrengths,
  playRound,
  range,
  strengths,
} from "./bots.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";
import { createPerson, thirdTime, type Habits } from "./rat-rider.ts";

/** Whole races take a while on a busy computer. */
vi.setConfig({ testTimeout: 60_000 });

test("races end in time and close, with all numbers of figures", () => {
  const winners = new Set<number | undefined>();
  const lengths: number[] = [];
  for (const seed of range(40)) {
    const figureCount = 2 + (seed % 5);
    const line = mixStrengths(figureCount, seed);
    const { seconds, ranking } = playRound({
      game: ratRace,
      seed,
      strengths: line,
    });
    expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    lengths.push(seconds);
    winners.add(ranking[0]?.[0]);
  }
  expect(Math.min(...lengths)).toBeGreaterThan(26);
  expect(Math.max(...lengths)).toBeLessThan(40);
  expect(winners).toEqual(new Set(range(6)));
});

test.each([
  { figureCount: 4, least: 0.13, most: 0.38 },
  { figureCount: 6, least: 0.06, most: 0.3 },
])("no lane at the start decides who wins ($figureCount)", (options) => {
  const { figureCount, least, most } = options;
  const line = range(figureCount).map((): BotStrength => "AVERAGE");
  const rounds = range(70).map((seed) => {
    const { ranking, start } = playRound({
      game: ratRace,
      seed,
      strengths: line,
    });
    // By their place from the back to the front of the yard.
    const places = range(figureCount).toSorted(
      (one, other) => (start[one]?.z ?? 0) - (start[other]?.z ?? 0),
    );
    return {
      ranking: ranking.map((group) =>
        group.map((position) => places.indexOf(position)),
      ),
    };
  });
  for (const share of countWins(rounds, figureCount)) {
    expect(share).toBeGreaterThan(least);
    expect(share).toBeLessThan(most);
  }
});

test("a stronger bot wins more often, but a weak one can win, too", () => {
  const wins = [0, 0, 0];
  for (const seed of range(60)) {
    const line = mixStrengths(3, seed);
    const { ranking } = playRound({ game: ratRace, seed, strengths: line });
    for (const winner of ranking[0] ?? []) {
      const strength = strengths.indexOf(line[winner] ?? "WEAK");
      wins[strength] = (wins[strength] ?? 0) + 1;
    }
  }
  const [weak = 0, average = 0, strong = 0] = wins;
  expect(weak).toBeGreaterThan(0);
  expect(average).toBeGreaterThan(weak);
  expect(strong).toBeGreaterThan(average);
});

/** How often somebody wins against average bots, from 0 to 1. */
function findShare(
  figureCount: number,
  createTrick: (seed: number) => Trick,
): number {
  const games = 50;
  const line = range(figureCount).map((): BotStrength => "AVERAGE");
  let wins = 0;
  for (const seed of range(games)) {
    const position = seed % figureCount;
    const tricks = { [position]: createTrick(seed) };
    const { rules } = playWithBots(ratRace, seed + 1, line, tricks);
    const [winners = []] = rules.rank();
    if (winners.includes(position)) wins += 1 / winners.length;
  }
  return wins / games;
}

const yardOf = (rules: MinigameRules) =>
  (rules as MinigameRules & { yard: Yard }).yard;

const play =
  (position: (seed: number) => number, habits: Habits) =>
  (seed: number): Trick =>
  (rules) =>
    createPerson(
      yardOf(rules),
      position(seed),
      createRandom(7000 + seed),
      habits,
    );

test.each([4, 6])("somebody at the keyboard has a chance (%i)", (count) => {
  const own = (seed: number) => seed % count;
  const share = findShare(count, play(own, thirdTime));
  expect(share).toBeGreaterThan(1 / count);
  expect(share).toBeLessThan(0.7);
});

test("whoever never bites still gets the fair share", () => {
  const own = (seed: number) => seed % 4;
  const share = findShare(4, play(own, { ...thirdTime, bites: 0 }));
  expect(share).toBeGreaterThan(0.2);
});

test("whoever plays for the first time wins now and then", () => {
  const beginner: Habits = {
    reaction: [13, 17],
    jumpError: 4,
    forgets: 0.12,
    errs: 0.16,
    bites: 0.005,
  };
  const own = (seed: number) => seed % 4;
  expect(findShare(4, play(own, beginner))).toBeGreaterThan(0.08);
});

test.each([
  { name: "does nothing", input: () => idle },
  {
    name: "only jumps",
    input: (step: number) => ({ ...idle, jump: step % 20 < 10 }),
  },
  {
    name: "only bites",
    input: (step: number) => ({ ...idle, shove: step % 10 < 5 }),
  },
])("whoever $name loses, but still gets ahead", ({ input }) => {
  const line = range(4).map((): BotStrength => "WEAK");
  let winCount = 0;
  for (const seed of range(20)) {
    let furthest = 0;
    const { ranking } = playRound({
      game: ratRace,
      seed,
      strengths: line,
      first: input,
      watch: ([own]) => {
        furthest = Math.max(furthest, own?.x ?? 0);
      },
    });
    if (ranking[0]?.includes(0)) winCount++;
    expect(furthest).toBeGreaterThan(100);
  }
  expect(winCount).toBeLessThan(3);
});
