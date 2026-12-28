import { describe, expect, test } from "vitest";
import {
  findBlows,
  marketBell,
} from "../src/client/minigames/market-bell/market-bell.ts";
import { marketBell as server } from "../src/server/minigames/market-bell.ts";
import type { MarketBellEvent } from "../src/shared/minigames/market-bell.ts";
import { range } from "./duel.ts";
import { watchGame } from "./watch-game.ts";

describe("Marktglocke", () => {
  test("tells whoever struck without the bell what it was", () => {
    const log: readonly MarketBellEvent[] = [
      { step: 10, signal: "PAN" },
      { step: 14, reason: "FOOLED", winner: 0 },
      { step: 60, reason: "FOOLED", winner: 1 },
      { step: 80, signal: "HORN" },
      { step: 85, reason: "BOTH_FOOLED" },
      { step: 120, signal: "BELL" },
      { step: 130, reason: "FASTER", winner: 0, milliseconds: 250 },
    ];
    const tell = (from: number, to: number) =>
      findBlows(log, from, to).map(({ position, text }) => [position, text]);
    expect(tell(12, 14)).toEqual([[1, "Nur Pfanne"]]);
    // Every step belongs to one frame only.
    expect(tell(14, 16)).toEqual([]);
    expect(tell(58, 61)).toEqual([[0, "Zu früh!"]]);
    expect(tell(84, 86)).toEqual([
      [0, "Nur Hupe"],
      [1, "Nur Hupe"],
    ]);
    // A clean hit speaks for itself.
    expect(tell(118, 140)).toEqual([[1, undefined]]);
    expect(findBlows(log, 118, 140)).toMatchObject([{ by: 0 }]);
  });

  test("whoever wins has more points, and every blow gets one star", () => {
    for (const seed of range(12)) {
      const { ranking, scores, details, happenings } = watchGame(
        server,
        marketBell,
        { figureCount: 2, seed },
      );
      const { log } = details as { log: readonly MarketBellEvent[] };
      const hitCounts = log.map((event) => {
        if (!("reason" in event) || event.reason === "ASLEEP") return 0;
        return "winner" in event ? 1 : 2;
      });
      const blowCount = hitCounts.reduce<number>((sum, one) => sum + one, 0);
      const stars = happenings.filter(({ kind }) => kind === "HIT");
      expect(stars).toHaveLength(blowCount);
      if (ranking.length < 2) continue;
      const [[winner = -1] = [], [loser = -1] = []] = ranking;
      expect(scores[winner]?.value).toBeGreaterThan(
        scores[loser]?.value ?? NaN,
      );
    }
  });
});
