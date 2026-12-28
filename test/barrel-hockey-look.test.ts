import { describe, expect, test } from "vitest";
import { barrelHockey } from "../src/client/minigames/barrel-hockey/barrel-hockey.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  type BarrelHockeyDetails,
  createBarrelHockeyRules,
  doubleStep,
  type Goal,
  lastStep,
} from "../src/shared/minigames/barrel-hockey.ts";
import type { Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

const names = ["Mia", "Jonas", "Lena", "Tom"];

function startRound(goals: readonly Goal[] = []) {
  const rules = createBarrelHockeyRules({
    figureCount: 4,
    random: createRandom(1),
  });
  const details = { ...(rules.details as BarrelHockeyDetails), goals };
  const round = barrelHockey.start(details, 4);
  const createMoment = (
    changes: Partial<Moment> = {},
    pawns: readonly Pawn[] = rules.pawns,
  ): Moment => ({
    phase: "PLAYING",
    startsIn: 0,
    step: 100,
    seenStep: 100,
    pawns,
    winners: [],
    ...changes,
  });
  return { round, createMoment, pawns: rules.pawns };
}

const goal = (changes: Partial<Goal> = {}): Goal => ({
  step: 100,
  team: 0,
  by: 1,
  worth: 1,
  ...changes,
});

test("both teams know their goal, and everybody the same keys", () => {
  const { teams = [] } = startRound().round;
  expect(teams.map(({ positions }) => positions)).toEqual([
    [0, 1],
    [2, 3],
  ]);
  expect(teams[0]?.task).toMatch(/hell.*rechts/);
  expect(teams[1]?.task).toMatch(/dunkel.*links/);
  expect(barrelHockey.keys.length).toBeGreaterThan(2);
});

test("the score is as large as it matters, the time is below", () => {
  const { round, createMoment } = startRound([
    goal(),
    goal({ team: 1, worth: 2 }),
  ]);
  const readAt = (step: number) => round.readMeter(createMoment({ step }));
  expect(readAt(0)).toEqual({ value: "1:2", caption: "noch 0:40" });
  expect(readAt(lastStep - 1).caption).toBe("noch 0:01");
  expect(readAt(lastStep).caption).toBe("Verlängerung");
});

describe("the news", () => {
  const tell = (goals: readonly Goal[], step: number) => {
    const { round, createMoment } = startRound(goals);
    return round.tellNews?.(createMoment({ step }), names);
  };

  test("name whoever has scored, also at the wrong end", () => {
    expect(tell([goal()], 110)).toBe("Jonas trifft");
    expect(tell([goal({ by: 2 })], 110)).toBe("Eigentor von Lena");
    expect(tell([goal({ by: -1 })], 110)).toBe("Tor für das Team Eisheilige");
    expect(tell([goal({ worth: 2 })], 110)).toBe(
      "Jonas trifft und zählt doppelt",
    );
    expect(tell([goal()], 300)).toBe("");
  });

  test("say when goals count twice, and when time is up", () => {
    expect(tell([], doubleStep + 5)).toMatch(/doppelt/);
    expect(tell([], doubleStep + 200)).toBe("");
    expect(tell([], lastStep + 5)).toMatch(/Verlängerung/);
    // Once it is over, nobody waits for another goal.
    const { round, createMoment } = startRound([goal()]);
    const over = createMoment({ step: lastStep + 5, phase: "RANKING" });
    expect(round.tellNews?.(over, names)).toBe("");
    expect(round.readMeter(over).caption).toBe("Endstand");
  });
});

test("the cards say what everybody is up to", () => {
  const { round, createMoment, pawns } = startRound();
  const describeWith = (pawn: Partial<Pawn>, changes: Partial<Moment> = {}) =>
    round.describePawn(
      1,
      createMoment(
        changes,
        pawns.map((other, index) =>
          index === 1 ? { ...other, ...pawn } : other,
        ),
      ),
    );
  expect(describeWith({ x: -5.5 })).toBe("hält hinten dicht");
  expect(describeWith({ x: 1 })).toBe("stürmt");
  expect(describeWith({ staggerSteps: 18 })).toBe("plattgewalzt");
  expect(describeWith({ staggerSteps: 5 })).toBe("rutscht weg");
  expect(describeWith({}, { phase: "RANKING", winners: [0, 1] })).toBe(
    "taut auf",
  );
});
