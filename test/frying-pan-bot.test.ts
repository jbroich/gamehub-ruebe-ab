import { expect, test } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { fryingPan } from "../src/server/minigames/frying-pan.ts";
import {
  expectFairPlaces,
  expectStrengthToCount,
  findAverage,
  findShareOfTurns,
  playCrowd,
  playCrowds,
} from "./crowd.ts";

test("everybody burns their feet now and then, and it stays open", () => {
  const games = playCrowds(fryingPan, 24);
  const blisters = games.flatMap(({ states }) =>
    (states.at(-1) ?? []).map((pawn) => pawn.blisters ?? 0),
  );
  expect(findAverage(blisters)).toBeGreaterThan(8);
  expect(findAverage(blisters)).toBeLessThan(24);
  expect(findShareOfTurns(games)).toBeGreaterThan(0.2);
});

test.each([2, 6])("no place at the start decides who wins (%i)", (count) => {
  expectFairPlaces(fryingPan, count);
});

test("in a crowd, nobody gains anything by coming first in the list", () => {
  const rounds = 200;
  const wins = [0, 0];
  for (let seed = 1; seed <= rounds; seed++) {
    const line = Array<BotStrength>(6).fill("AVERAGE");
    const winners = playCrowd(fryingPan, seed, line).leaders.at(-1) ?? [];
    for (const winner of winners) {
      const half = winner < 3 ? 0 : 1;
      wins[half] = (wins[half] ?? 0) + 1 / winners.length;
    }
  }
  // Before every second step began at the other end, it was 58 to 42.
  expect((wins[0] ?? 0) / rounds).toBeGreaterThan(0.45);
  expect((wins[0] ?? 0) / rounds).toBeLessThan(0.55);
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(fryingPan);
});
