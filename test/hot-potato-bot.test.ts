import { expect, test } from "vitest";
import { hotPotato } from "../src/server/minigames/hot-potato.ts";
import type { HotPotatoDetails } from "../src/shared/minigames/hot-potato.ts";
import {
  expectFairPlaces,
  expectStrengthToCount,
  findAverage,
  findShareOfTurns,
  playCrowds,
} from "./crowd.ts";
import { createPotatoPerson } from "./hot-potato-person.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";

test("every potato has several owners, and it stays open", () => {
  const games = playCrowds(hotPotato, 24);
  const passes = games.map(({ details }) => {
    const known = new Map<string, number>();
    for (const { potatoes } of details as HotPotatoDetails[]) {
      for (const { id, passes: owners } of potatoes) {
        known.set(String(id), owners.length - 1);
      }
    }
    return findAverage([...known.values()]);
  });
  // More than that would be a mess, and less is boring.
  expect(findAverage(passes)).toBeGreaterThan(2.5);
  expect(findAverage(passes)).toBeLessThan(5.5);
  expect(findShareOfTurns(games)).toBeGreaterThan(0.15);
}, 60_000);

test.each([2, 6])(
  "no place at the start decides who wins (%i)",
  (count) => expectFairPlaces(hotPotato, count),
  90_000,
);

test("a stronger bot wins more often", () => {
  expectStrengthToCount(hotPotato);
}, 60_000);

/** In how many of these games somebody wins who plays differently than bots. */
function countWins(
  figureCount: number,
  rounds: number,
  findTrick: (position: number, seed: number) => Trick,
): number {
  const bots = Array.from({ length: figureCount }, () => "AVERAGE" as const);
  let wins = 0;
  for (let seed = 1; seed <= rounds; seed++) {
    const position = seed % figureCount;
    const { rules } = playWithBots(hotPotato, seed, bots, {
      [position]: findTrick(position, seed),
    });
    const [best = []] = rules.rank();
    if (best.includes(position)) wins += 1 / best.length;
  }
  return wins / rounds;
}

test("a person wins about as often as a bot", () => {
  const share = countWins(4, 60, createPotatoPerson);
  expect(share).toBeGreaterThan(0.12);
  expect(share).toBeLessThan(0.45);
}, 60_000);

test("nobody wins by holding or hammering a single key", () => {
  const hold: Trick = () => () => ({ x: 1, z: 0, jump: false, shove: false });
  const hammer: Trick = () => (_, step) => ({
    x: 0,
    z: 0,
    jump: false,
    shove: step % 2 === 0,
  });
  expect(countWins(4, 24, () => hold)).toBeLessThan(0.1);
  expect(countWins(4, 24, () => hammer)).toBeLessThan(0.1);
}, 60_000);
