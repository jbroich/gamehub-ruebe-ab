import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { shredder } from "../src/client/minigames/shredder/shredder.ts";
import { frontZ } from "../src/shared/minigames/shredder.ts";
import { createPawn, type Pawn } from "../src/shared/movement.ts";

function describeAll(pawns: Pawn[], changes: Partial<Moment> = {}): string[] {
  const round = shredder.start(
    { seed: 1, figureCount: pawns.length },
    pawns.length,
  );
  const moment: Moment = {
    phase: "PLAYING",
    startsIn: 0,
    step: 100,
    seenStep: 96,
    pawns,
    winners: [],
    ...changes,
  };
  return pawns.map((_, position) => round.describePawn(position, moment));
}

describe("what the cards say", () => {
  const front = createPawn(0, frontZ);
  const back = createPawn(0, -4);

  test("tells who leads and who is almost gone", () => {
    const middle = createPawn(0, 1);
    expect(describeAll([front, middle, back])).toEqual([
      "in Führung",
      "lässt nach",
      "fast Salat",
    ]);
  });

  test("two at the front share the lead, so nobody has it", () => {
    expect(describeAll([front, front, back])).toEqual([
      "vorn dabei",
      "vorn dabei",
      "fast Salat",
    ]);
  });

  test("whoever is out is salad, no matter what happens afterwards", () => {
    const gone = { ...back, y: -20 };
    expect(describeAll([gone, front])).toEqual(["Salat", "in Führung"]);
    const over = { phase: "RANKING", winners: [1] } as const;
    expect(describeAll([gone, front], over)).toEqual(["Salat", "am Stück"]);
  });

  test("jumping and standing on a crate are two different things", () => {
    const jumping = { ...front, y: 0.85, velocityY: 4 };
    const riding = { ...front, y: 0.85, velocityY: 0 };
    expect(describeAll([jumping, riding])).toEqual([
      "im Sprung",
      "fährt Kiste",
    ]);
  });
});

test("the clock stops with the belt", () => {
  const details = { seed: 1, figureCount: 4 };
  const round = shredder.start(details, 4);
  const moment = { phase: "PLAYING", startsIn: 0, pawns: [], winners: [] };
  const readAt = (step: number) =>
    round.readMeter({ ...moment, phase: "PLAYING", step, seenStep: step });
  expect(readAt(30 * 72 + 1)).toEqual({
    value: "1:12",
    caption: "Band 23 km/h",
  });
  round.update({ ...details, stopsAt: 30 * 12 });
  expect(readAt(30 * 72)).toEqual({ value: "0:12", caption: "Band 0 km/h" });
});

test("several at once are a mixed salad", () => {
  expect(shredder.describeExit(["Tom"])).toBe("Tom ist jetzt Salat.");
  expect(shredder.describeExit(["Mia", "Tom"])).toBe(
    "Mia und Tom sind jetzt ein gemischter Salat.",
  );
});
