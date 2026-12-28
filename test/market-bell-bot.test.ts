import { expect, test, vi } from "vitest";
import { marketBell } from "../src/server/minigames/market-bell.ts";
import {
  countPoints,
  type MarketBellDetails,
} from "../src/shared/minigames/market-bell.ts";
import { comparePair, playDuel, range, sleep } from "./duel.ts";

/** Whole duels take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

test("equal bots win equally often on both sides, after about eight seconds", () => {
  for (const strength of ["WEAK", "AVERAGE", "STRONG"] as const) {
    const pair = comparePair(marketBell, 400, [strength, strength]);
    expect(pair.winShare, strength).toBeGreaterThan(0.43);
    expect(pair.winShare, strength).toBeLessThan(0.57);
    expect(pair.drawCount).toBeLessThan(6);
    expect(pair.averageSeconds).toBeGreaterThan(6.5);
    expect(pair.averageSeconds).toBeLessThan(9.5);
    expect(pair.shortestSeconds).toBeGreaterThan(3);
    expect(pair.longestSeconds).toBeLessThan(20);
  }
});

test("a stronger bot wins more often, but not always", () => {
  for (const pair of [
    ["STRONG", "AVERAGE"],
    ["AVERAGE", "WEAK"],
  ] as const) {
    const { winShare } = comparePair(marketBell, 400, pair);
    expect(winShare).toBeGreaterThan(0.6);
    expect(winShare).toBeLessThan(0.85);
  }
});

test("bots react like people, and fall for things like people", () => {
  const milliseconds: number[] = [];
  const reasons = new Map<string, number>();
  for (const seed of range(200)) {
    const { details } = playDuel(marketBell, seed, ["AVERAGE", "AVERAGE"]);
    for (const event of (details as MarketBellDetails).log) {
      if (!("reason" in event)) continue;
      reasons.set(event.reason, (reasons.get(event.reason) ?? 0) + 1);
      if (event.reason === "FASTER") milliseconds.push(event.milliseconds);
    }
  }
  expect(Math.min(...milliseconds)).toBeGreaterThan(200);
  expect(Math.max(...milliseconds)).toBeLessThan(520);
  const [faster = 0, fooled = 0] = ["FASTER", "FOOLED"].map((reason) =>
    reasons.get(reason),
  );
  expect(fooled / (faster + fooled)).toBeGreaterThan(0.15);
  expect(fooled / (faster + fooled)).toBeLessThan(0.45);
  expect(reasons.get("ASLEEP")).toBeUndefined();
});

test("a bot does not lose to whoever only waits", () => {
  const { winShare } = comparePair(marketBell, 100, [sleep, "WEAK"]);
  // Waiting wins a round if the bot falls for something, but rarely two of them.
  expect(winShare).toBeLessThan(0.3);
  const duel = playDuel(marketBell, 2, ["STRONG", sleep]);
  const { log } = duel.details as MarketBellDetails;
  expect(countPoints(log)[0]).toBeGreaterThan(0);
});
