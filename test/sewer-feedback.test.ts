import { describe, expect, test } from "vitest";
import { sewer } from "../src/client/minigames/sewer/sewer.ts";
import { sewer as server } from "../src/server/minigames/sewer.ts";
import { sewer as rules } from "../src/shared/minigames/sewer.ts";
import { hasFallen } from "../src/shared/movement.ts";
import { watchGame } from "./watch-game.ts";

describe.each([2, 4, 6])("Kanalratte with %i", (figureCount) => {
  const game = watchGame(server, sewer, { figureCount, seed: 3 });
  const { happenings, states, ranking, scores } = game;
  const swimmers = (states.at(-1) ?? []).filter(hasFallen).length;

  test("everybody who bathes is told so once", () => {
    const falls = happenings.filter(({ kind }) => kind === "LOSE");
    expect(falls).toHaveLength(swimmers);
    expect(new Set(falls.map(({ position }) => position)).size).toBe(swimmers);
  });

  test("whoever is hit reads how many tries are left", () => {
    const allowed = [2, 1].map((left) => `Noch ${left}!`);
    expect(rules.rowCount).toBe(allowed.length + 1);
    const texts = happenings.flatMap(({ kind, text }) =>
      kind === "HIT" && text?.startsWith("Noch") ? [text] : [],
    );
    // Whoever swims in the end was hit once for every row before.
    expect(texts.length).toBeGreaterThanOrEqual(swimmers);
    expect(allowed).toEqual(expect.arrayContaining(texts));
  });

  test("whoever wins has outlived the most", () => {
    const values = scores.map((score) => score?.value ?? NaN);
    for (const winner of ranking[0] ?? []) {
      expect(values[winner]).toBe(Math.max(...values));
    }
  });
});
