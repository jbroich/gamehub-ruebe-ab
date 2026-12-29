import { describe, expect, test } from "vitest";
import { kresseSaysDemo } from "../src/client/minigames/kresse-says/demo.ts";
import {
  kresseSays,
  tellNews,
} from "../src/client/minigames/kresse-says/kresse-says.ts";
import { fallSteps } from "../src/client/minigames/kresse-says/show.ts";
import { kresseSays as server } from "../src/server/minigames/kresse-says.ts";
import {
  isMistake,
  type KresseSaysDetails,
  type Verdict,
} from "../src/shared/minigames/kresse-says.ts";
import { watchGame } from "./watch-game.ts";

const names = ["Mia", "Jonas", "Lena"];

function decide(
  verdicts: readonly Verdict[],
  hasZack: boolean,
): KresseSaysDetails {
  return {
    figureCount: verdicts.length,
    orders: [
      {
        from: 10,
        word: hasZack ? "ZACK" : "ZICK",
        command: "LEFT",
        shownAt: 30,
        endsAt: 60,
      },
    ],
    results: [{ verdicts, scores: verdicts.map(() => 0) }],
  };
}

describe("the news", () => {
  test("name whoever has to wash now, once everybody could see it", () => {
    const details = decide(["FIRST", "WRONG", "LATE"], true);
    expect(tellNews(details, 59, names)).toBe("");
    expect(tellNews(details, 61, names)).toBe("Kompost für Jonas und Lena.");
    expect(tellNews(details, 200, names)).toBe("");
  });

  test("say why, if nobody had shouted", () => {
    const tell = (...verdicts: Verdict[]) =>
      tellNews(decide(verdicts, false), 61, names);
    expect(tell("CALM", "FOOLED", "CALM")).toBe(
      "Kein Zack! Kompost für Jonas.",
    );
    expect(tell("FOOLED", "FOOLED", "FOOLED")).toBe(
      "Kein Zack! Kompost für alle.",
    );
    expect(tell("CALM", "CALM", "CALM")).toContain("Kresse schmollt");
  });

  test("name whoever was the fastest", () => {
    const details = decide(["RIGHT", "FIRST", "RIGHT"], true);
    expect(tellNews(details, 61, names)).toBe("Jonas: am schnellsten.");
  });
});

test("the example shows the first one, somebody fooled, and how it hurts", () => {
  for (const count of [2, 3, 4, 5, 6]) {
    for (let own = 0; own < count; own++) {
      const { rules, steer, length, star } = kresseSaysDemo.start(count, own);
      let { pawns } = rules;
      for (let step = 1; step <= length; step++) {
        pawns = rules.step(pawns, steer(pawns, step), step);
      }
      const { orders, results } = rules.details as KresseSaysDetails;
      expect(star).toBe(own);
      const verdicts = results.map((result) => result.verdicts);
      expect(verdicts.map((all) => all[own])).toEqual([
        "FIRST",
        "CALM",
        "FIRST",
        "FOOLED",
      ]);
      expect(verdicts[1]?.filter(isMistake)).toEqual(["FOOLED"]);
      // There has to be time to laugh about it.
      expect(length - (orders[3]?.endsAt ?? 0)).toBeGreaterThan(30);
    }
  }
});

test.each([2, 4, 6])("a page tells everything that counts (%i)", (count) => {
  const { happenings, details, ranking, scores, end, round } = watchGame(
    server,
    kresseSays,
    { figureCount: count, seed: 3 },
  );
  const { orders, results } = details as KresseSaysDetails;
  // Every bucket is told once, in the moment in which it arrives.
  const expected = results.flatMap(({ verdicts }, number) =>
    verdicts.flatMap((verdict, position) =>
      isMistake(verdict)
        ? [`${position} ${(orders[number]?.endsAt ?? 0) + fallSteps}`]
        : [],
    ),
  );
  const told = happenings
    .filter(({ kind }) => kind === "HIT")
    // The page shows everything so many steps later.
    .map(({ position, step }) => `${position} ${step - 5}`);
  expect(told).toEqual(expected);
  for (const { text } of happenings) {
    expect(text?.length ?? 0).toBeLessThanOrEqual(10);
  }
  const values = scores.map((score) => score?.value ?? 0);
  const best = Math.max(...values);
  expect(ranking[0]).toEqual(
    [...values.keys()].filter((position) => values[position] === best),
  );
  expect(round.describePawn(0, end)).toMatch(/Punkte?$/);
});
