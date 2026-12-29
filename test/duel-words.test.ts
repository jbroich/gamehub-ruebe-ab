import { describe, expect, test } from "vitest";
import {
  describeRoundEnd,
  type RoundEnd,
} from "../src/client/minigames/duel-words.ts";
import { duelPace, isDecisive } from "../src/shared/minigames/duel.ts";

const names = ["Mia", "Jonas"];
const end: RoundEnd = {
  score: [1, 0],
  goal: 3,
  winner: 0,
  reason: "Jonas lag im Wasser.",
  stepsPast: 30,
  stepsLeft: 48,
  next: 2,
};
const describeEnd = (changes: Partial<RoundEnd> = {}) =>
  describeRoundEnd({ ...end, ...changes }, names);

describe("between two rounds", () => {
  test("everybody sees it first, and only then reads about it", () => {
    expect(describeEnd({ stepsPast: 5 })).toBeUndefined();
    expect(describeEnd()).toEqual({
      kind: "RESULT",
      title: "Punkt für Mia!",
      reason: "Jonas lag im Wasser.",
      winner: 0,
      outlook: "Mia führt 1:0.",
    });
  });

  test("a round without a point says so, and names no winner", () => {
    const sign = describeEnd({ score: [1, 1], winner: undefined });
    expect(sign).toMatchObject({ title: "Kein Punkt!" });
    expect(sign?.winner).toBeUndefined();
    expect(sign?.outlook).toBe("Es steht 1:1.");
  });

  test("whoever is close to it is named, and the last round as such", () => {
    expect(describeEnd({ score: [1, 2] })?.outlook).toBe(
      "Jonas fehlt noch ein Punkt.",
    );
    expect(describeEnd({ stepsLeft: 10 })).toMatchObject({
      kind: "NEXT",
      title: "Runde 2",
      isDecisive: false,
    });
    const last = { score: [2, 2], stepsLeft: 10, next: 5 } as const;
    expect(describeEnd(last)).toEqual({
      kind: "NEXT",
      title: "Entscheidung!",
      reason: "Gleichstand. Der nächste Punkt gewinnt.",
      isDecisive: true,
    });
  });

  test("there is time to read what it says", () => {
    const signs = Array.from({ length: duelPace.breakSteps }, (_, past) =>
      describeEnd({
        stepsPast: past,
        stepsLeft: duelPace.breakSteps - past,
      }),
    );
    const readable = signs.filter((sign) => sign?.kind === "RESULT");
    expect(readable.length).toBeGreaterThanOrEqual(36);
  });
});

test("the end says who has won, how, and why", () => {
  const over = { score: [2, 3], winner: 1, stepsLeft: undefined } as const;
  expect(describeEnd({ ...over, reason: "Mia lag im Wasser." })).toEqual({
    kind: "END",
    title: "Jonas gewinnt 3:2!",
    reason: "Mia lag im Wasser.",
    winner: 1,
  });
});

test("it is decisive as soon as one of both only needs one more point", () => {
  expect(isDecisive([1, 1], 3)).toBe(false);
  expect(isDecisive([0, 2], 3)).toBe(true);
  // Still so at the end, or the music would calm down for the last moment.
  expect(isDecisive([1, 3], 3)).toBe(true);
});
