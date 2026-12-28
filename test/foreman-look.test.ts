import { describe, expect, test } from "vitest";
import { foreman } from "../src/client/minigames/foreman/foreman.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  createForemanRules,
  findDropX,
  foreman as rules,
  type ForemanDetails,
  frontX,
  Shift,
  shiftSteps,
} from "../src/shared/minigames/foreman.ts";
import { createPawn, type Pawn } from "../src/shared/movement.ts";

function startRound(figureCount: number) {
  const { details, pawns } = createForemanRules({ figureCount });
  return { round: foreman.start(details, figureCount), details, pawns };
}

function createMoment(
  pawns: readonly Pawn[],
  changes: Partial<Moment> = {},
): Moment {
  return {
    phase: "PLAYING",
    startsIn: 0,
    step: 100,
    seenStep: 96,
    pawns,
    winners: [],
    ...changes,
  };
}

describe("the teams", () => {
  test.each([
    { figureCount: 4, leaders: [0], crew: [1, 2, 3] },
    { figureCount: 6, leaders: [0, 1], crew: [2, 3, 4, 5] },
  ])("both know what to do ($figureCount)", (options) => {
    const { figureCount, leaders, crew } = options;
    const { teams = [] } = startRound(figureCount).round;
    expect(teams.map(({ positions }) => positions)).toEqual([leaders, crew]);
    for (const { name, task, keys } of teams) {
      expect(name).toBeTruthy();
      expect(task).toMatch(/\.$/);
      expect(keys.length).toBeGreaterThan(1);
    }
    // Otherwise, everybody would read the keys of both sides.
    expect(foreman.keys).toEqual([]);
  });
});

describe("what the cards say", () => {
  const { round, pawns } = startRound(4);
  const [boss] = pawns as [Pawn];
  const describeAll = (crew: Pawn[], changes: Partial<Moment> = {}) => {
    const moment = createMoment([boss, ...crew], changes);
    return moment.pawns.map((_, position) =>
      round.describePawn(position, moment),
    );
  };

  test("the boss counts what is in store, the crew how far it is", () => {
    const front = createPawn(frontX, 0);
    const middle = createPawn(0, 1);
    const back = createPawn(-3, -1);
    expect(describeAll([front, middle, back], { step: 1 })).toEqual([
      `${rules.firstStore} auf Lager`,
      "rennt vorn",
      "fällt zurück",
      "fast im Müll",
    ]);
  });

  test("jumping and riding are two different things", () => {
    const jumping = { ...createPawn(1, 0), y: 0.85, velocityY: 4 };
    const riding = { ...createPawn(1, 0), y: 0.85, velocityY: 0 };
    const [, first, second] = describeAll([jumping, riding]);
    expect([first, second]).toEqual(["im Sprung", "fährt mit"]);
  });

  test("whoever is out lies in the container, even as a winner", () => {
    const gone = { ...createPawn(-4, 0), y: -3 };
    const here = createPawn(2, 0);
    const over = { phase: "RANKING", winners: [1, 2] } as const;
    expect(describeAll([gone, here], over)).toEqual([
      "ist bedient",
      "im Container",
      "hat Feierabend",
    ]);
  });
});

test("the clock runs down to the end of the shift, and stops with it", () => {
  const { round, details, pawns } = startRound(4);
  const readAt = (step: number) =>
    round.readMeter(createMoment(pawns, { step })).value;
  expect(readAt(0)).toBe(`0:${rules.shiftSeconds}`);
  expect(readAt(shiftSteps - 1)).toBe("0:01");
  expect(readAt(shiftSteps + 40)).toBe("0:00");
  round.update({ ...(details as ForemanDetails), stopsAt: shiftSteps - 300 });
  expect(readAt(shiftSteps)).toBe("0:10");
});

test("whoever stands on a crate moves along with it, and nobody else", () => {
  const { round } = startRound(4);
  const shift = new Shift(4);
  shift.drop(0, 1, false, 10);
  round.update({ figureCount: 4, ...shift.news });
  const [crate] = shift.thingsAt(80);
  if (!crate || !round.adjust) throw new Error("There is nothing to ride on");
  const moved = shift.distanceAt(84) - shift.distanceAt(80);
  const rider = { ...createPawn(crate.x, crate.z), y: crate.height };
  expect(round.adjust(rider, 80, 84).x).toBeCloseTo(crate.x - moved);
  const far = createPawn(crate.x - 3, crate.z);
  expect(round.adjust(far, 80, 84)).toBe(far);
  const boss = { ...createPawn(findDropX(0), crate.z), y: rules.cabinHeight };
  expect(round.adjust(boss, 33, 40)).toBe(boss);
});

test("whoever falls off lands in the container", () => {
  expect(foreman.describeExit(["Tom"])).toBe("Tom liegt im Container.");
  expect(foreman.describeExit(["Mia", "Tom"])).toBe(
    "Mia und Tom liegen im Container.",
  );
});
