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
  barrel: 0,
  number: 0,
  ...changes,
});

test("both teams know their goal, and everybody the same keys", () => {
  const { teams = [] } = startRound().round;
  expect(teams.map(({ positions }) => positions)).toEqual([
    [0, 1],
    [2, 3],
  ]);
  expect(teams[0]?.task).toMatch(/Blauen.*rechts.*rote/);
  expect(teams[1]?.task).toMatch(/Roten.*links.*blaue/);
  expect(barrelHockey.keys.length).toBeGreaterThan(1);
});

test("the time runs, and the score belongs to the whole team", () => {
  const { round, createMoment } = startRound([
    goal(),
    goal({ team: 1, worth: 2 }),
  ]);
  const readAt = (step: number) => round.readMeter(createMoment({ step }));
  expect(readAt(0)).toEqual({ value: "0:40", caption: "Noch zu spielen" });
  expect(readAt(doubleStep).caption).toBe("Tore zählen doppelt");
  expect(readAt(lastStep)).toEqual({ value: "0:08", caption: "Verlängerung" });
  const scores = [0, 1, 2, 3].map(
    (position) => round.readScore?.(position, createMoment())?.value,
  );
  expect(scores).toEqual([1, 1, 2, 2]);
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
  expect(describeWith({ x: -5.5 })).toBe("hält dicht");
  expect(describeWith({ x: 1 })).toBe("stürmt");
  expect(describeWith({ staggerSteps: 18 })).toBe("plattgewalzt");
  expect(describeWith({ staggerSteps: 5 })).toBe("rutscht weg");
  expect(describeWith({}, { phase: "RANKING", winners: [0, 1] })).toBe(
    "taut auf",
  );
});

describe("the example", () => {
  test.each([4, 6])("shows everybody a goal and an accident (%i)", (count) => {
    for (let own = 0; own < count; own++) {
      const demo = barrelHockey.demo?.start(count, own);
      if (!demo) throw new Error("There is no example");
      expect(demo.star).toBe(own);
      let { pawns } = demo.rules;
      let wasFlattened = false;
      for (let step = 1; step <= demo.length; step++) {
        pawns = demo.rules.step(pawns, demo.steer(pawns, step), step);
        wasFlattened ||= (pawns[own]?.staggerSteps ?? 0) > 15;
      }
      const [goal] = (demo.rules.details as BarrelHockeyDetails).goals;
      expect(goal).toMatchObject({ by: own, team: own < count / 2 ? 0 : 1 });
      expect(wasFlattened).toBe(true);
      for (const { text } of demo.captions) {
        expect(text.length).toBeLessThanOrEqual(45);
      }
    }
  });
});

test("whoever is flattened or scores is told once", () => {
  const { round, createMoment, pawns } = startRound();
  const before = createMoment();
  const flat = pawns.map((pawn, position) =>
    position === 2 ? { ...pawn, staggerSteps: 20 } : pawn,
  );
  const now = createMoment({ step: 101 }, flat);
  expect(round.findHappenings?.(now, before)).toEqual([
    { kind: "HIT", position: 2, text: "Platt!" },
  ]);
  expect(round.findHappenings?.(now, now)).toEqual([]);
  round.update({ figureCount: 4, drops: [], goals: [goal()] });
  expect(round.findHappenings?.(now, now)).toEqual([
    { kind: "BRING", position: 1 },
  ]);
  expect(round.findHappenings?.(now, now)).toEqual([]);
});

test("the arrow points at the barrel, as long as it is in play", () => {
  const { round, createMoment } = startRound();
  expect(round.findTarget?.(0, createMoment())).toEqual([0, 0, 0]);
});
