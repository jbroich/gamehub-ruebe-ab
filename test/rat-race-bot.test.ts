import { expect, test, vi } from "vitest";
import { ratRace } from "../src/server/minigames/rat-race.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { idle } from "../src/shared/movement.ts";
import {
  countWins,
  mixStrengths,
  playRound,
  range,
  strengths,
} from "./bots.ts";

/** Whole races take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

test("races end in time and close, with all numbers of figures", () => {
  const winners = new Set<number | undefined>();
  const lengths: number[] = [];
  for (const seed of range(60)) {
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
  { figureCount: 4, least: 0.15, most: 0.36 },
  { figureCount: 6, least: 0.08, most: 0.28 },
])("no place at the start decides who wins ($figureCount)", (options) => {
  const { figureCount, least, most } = options;
  const line = range(figureCount).map((): BotStrength => "AVERAGE");
  const rounds = range(90).map((seed) => {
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
  for (const seed of range(90)) {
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
  for (const seed of range(30)) {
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
    expect(furthest).toBeGreaterThan(60);
  }
  expect(winCount).toBeLessThan(3);
});
