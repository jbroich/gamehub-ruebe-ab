import { expect, test } from "vitest";
import { crateCraze } from "../src/client/minigames/crate-craze/crate-craze.ts";
import { crateCraze as server } from "../src/server/minigames/crate-craze.ts";
import { range } from "./duel.ts";
import { watchGame } from "./watch-game.ts";

test("whoever wins has the highest number, and every fall is told once", () => {
  let falls = 0;
  for (const seed of range(4)) {
    const { ranking, scores, happenings, changes } = watchGame(
      server,
      crateCraze,
      { figureCount: 4, seed: seed + 1 },
    );
    const heights = scores.map((score) => score?.value ?? NaN);
    const best = Math.max(...heights);
    for (const winner of ranking[0] ?? []) expect(heights[winner]).toBe(best);

    const told = happenings.filter(({ kind }) => kind === "LOSE");
    falls += told.length;
    const lost = changes.filter(({ difference }) => difference < -20);
    expect(told.length).toBeGreaterThanOrEqual(lost.length);
    // A tower that only settles is no news.
    for (const { difference, step } of changes) {
      if (step < 840) expect(Math.abs(difference)).toBeGreaterThan(20);
    }
  }
  expect(falls).toBeGreaterThan(0);
});
