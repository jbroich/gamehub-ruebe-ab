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
    const counts = scores.map((score) => score?.value ?? NaN);
    const best = Math.max(...counts);
    for (const winner of ranking[0] ?? []) expect(counts[winner]).toBe(best);

    const told = happenings.filter(({ kind }) => kind === "LOSE");
    falls += told.length;
    const lost = changes.filter(({ difference }) => difference < 0);
    expect(told.length).toBeGreaterThanOrEqual(lost.length);
    // They land one after the other.
    for (const { difference } of changes) {
      if (difference > 0) expect(difference).toBe(1);
    }
  }
  expect(falls).toBeGreaterThan(0);
});
