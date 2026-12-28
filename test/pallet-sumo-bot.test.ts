import { expect, test, vi } from "vitest";
import { palletSumo } from "../src/server/minigames/pallet-sumo.ts";
import type { PalletSumoDetails } from "../src/shared/minigames/pallet-sumo.ts";
import { comparePair, playDuel, range, sleep } from "./duel.ts";

/** Whole duels take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

test("equal bots win equally often on both sides, after about eight seconds", () => {
  for (const strength of ["WEAK", "AVERAGE", "STRONG"] as const) {
    const pair = comparePair(palletSumo, 400, [strength, strength]);
    expect(pair.winShare, strength).toBeGreaterThan(0.42);
    expect(pair.winShare, strength).toBeLessThan(0.58);
    expect(pair.drawCount).toBe(0);
    expect(pair.averageSeconds).toBeGreaterThan(5.5);
    expect(pair.averageSeconds).toBeLessThan(9);
    // Nobody waits for ages, and nobody only gets to see the explanation.
    expect(pair.shortestSeconds).toBeGreaterThan(2);
    expect(pair.longestSeconds).toBeLessThan(11);
  }
});

test("a stronger bot wins more often, but not always", () => {
  for (const pair of [
    ["STRONG", "AVERAGE"],
    ["AVERAGE", "WEAK"],
  ] as const) {
    const { winShare } = comparePair(palletSumo, 400, pair);
    expect(winShare).toBeGreaterThan(0.52);
    expect(winShare).toBeLessThan(0.8);
  }
  const { winShare } = comparePair(palletSumo, 400, ["STRONG", "WEAK"]);
  expect(winShare).toBeGreaterThan(0.58);
});

test("whoever just stands there loses to every bot", () => {
  const { winShare } = comparePair(palletSumo, 60, [sleep, "WEAK"]);
  expect(winShare).toBeLessThan(0.1);
});

test("most of them get back from their first bath and go on", () => {
  const comebacks = range(100).filter((seed) => {
    const duel = playDuel(palletSumo, seed + 1, ["AVERAGE", "AVERAGE"]);
    const { baths, loser } = duel.details as PalletSumoDetails;
    return loser !== undefined && baths[loser] === 2;
  });
  expect(comebacks.length).toBeGreaterThan(60);
});
