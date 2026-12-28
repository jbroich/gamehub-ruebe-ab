import { expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { sewer } from "../src/server/minigames/sewer.ts";
import { idle } from "../src/shared/movement.ts";
import { playWithBots } from "./play-with-bots.ts";

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];
const alike = (count: number, strength: BotStrength = "AVERAGE") =>
  Array<BotStrength>(count).fill(strength);

/** One bot of each strength, over and over. */
const mix = (figureCount: number, seed: number) =>
  range(figureCount).map(
    (position) => strengths[(seed + position) % 3] as BotStrength,
  );

test("hundreds of rides end in time, with all numbers of figures", () => {
  const lengths: number[] = [];
  const winners = new Set<number | undefined>();
  let draws = 0;
  for (const seed of range(240)) {
    const figureCount = 2 + (seed % 5);
    const { rules, seconds } = playWithBots(
      sewer,
      seed,
      mix(figureCount, seed),
    );
    expect(rules.isOver).toBe(true);
    const ranking = rules.rank();
    expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    lengths.push(seconds);
    winners.add(ranking[0]?.[0]);
    if ((ranking[0]?.length ?? 0) > 1) draws++;
  }
  expect(Math.max(...lengths)).toBeLessThan(60);
  expect(Math.min(...lengths)).toBeGreaterThan(5);
  // Two who go down in the same moment are rare.
  expect(draws / lengths.length).toBeLessThan(0.06);
  expect(winners).toEqual(new Set(range(6)));
});

test.each([
  { figureCount: 4, shortest: 28, longest: 37 },
  { figureCount: 6, shortest: 33, longest: 42 },
])("a ride usually lasts half a minute ($figureCount)", (options) => {
  const { figureCount, shortest, longest } = options;
  const lengths = range(80)
    .map((seed) => playWithBots(sewer, seed, alike(figureCount)).seconds)
    .toSorted((one, other) => one - other);
  expect(lengths[40]).toBeGreaterThan(shortest);
  expect(lengths[40]).toBeLessThan(longest);
});

test("whoever holds one key only is out early", () => {
  for (const input of [idle, { ...idle, z: 1 }, { ...idle, jump: true }]) {
    let wins = 0;
    for (const seed of range(40)) {
      const { rules } = playWithBots(sewer, seed, alike(4, "WEAK"), {
        0: input,
      });
      if (rules.rank()[0]?.includes(0)) wins++;
    }
    expect(wins / 40).toBeLessThan(0.08);
  }
});

test.each([
  { figureCount: 4, least: 0.17, most: 0.34 },
  { figureCount: 6, least: 0.1, most: 0.24 },
])("no place at the start decides who wins ($figureCount)", (options) => {
  const { figureCount, least, most } = options;
  const count = 300;
  const winsByPlace = new Map<number, number>();
  for (const seed of range(count)) {
    const { rules } = playWithBots(sewer, seed, alike(figureCount));
    const [winners = []] = rules.rank();
    for (const winner of winners) {
      const place = rules.pawns[winner]?.x ?? 0;
      const wins = winsByPlace.get(place) ?? 0;
      winsByPlace.set(place, wins + 1 / winners.length);
    }
  }
  expect(winsByPlace.size).toBe(figureCount);
  for (const wins of winsByPlace.values()) {
    expect(wins / count).toBeGreaterThan(least);
    expect(wins / count).toBeLessThan(most);
  }
});

test("a stronger bot wins more often", () => {
  const wins = [0, 0, 0];
  for (const seed of range(120)) {
    // Everybody plays every figure equally often.
    const { rules } = playWithBots(sewer, seed, mix(3, seed));
    for (const winner of rules.rank()[0] ?? []) {
      const strength = (seed + winner) % 3;
      wins[strength] = (wins[strength] ?? 0) + 1;
    }
  }
  const [weak = 0, average = 0, strong = 0] = wins;
  expect(weak).toBeGreaterThan(0);
  expect(average).toBeGreaterThan(weak);
  expect(strong).toBeGreaterThan(average);
});
