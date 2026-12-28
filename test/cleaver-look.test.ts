import { describe, expect, test } from "vitest";
import { cleaver } from "../src/client/minigames/cleaver/cleaver.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  Board,
  cleaver as rules,
  type CleaverDetails,
  createCleaverRules,
  lastStep,
} from "../src/shared/minigames/cleaver.ts";
import type { Pawn } from "../src/shared/movement.ts";

function startRound(figureCount: number) {
  const { details, pawns } = createCleaverRules({ figureCount });
  const known = details as CleaverDetails;
  return { round: cleaver.start(known, figureCount), details: known, pawns };
}

const createMoment = (
  pawns: readonly Pawn[],
  changes: Partial<Moment> = {},
): Moment => ({
  phase: "PLAYING",
  startsIn: 0,
  step: 100,
  seenStep: 100,
  pawns,
  winners: [],
  ...changes,
});

test.each([
  { figureCount: 4, leaders: [0], runners: [1, 2, 3] },
  { figureCount: 6, leaders: [0, 1], runners: [2, 3, 4, 5] },
])("both teams know what to do ($figureCount)", (options) => {
  const { figureCount, leaders, runners } = options;
  const { teams = [] } = startRound(figureCount).round;
  expect(teams.map(({ positions }) => positions)).toEqual([leaders, runners]);
  for (const { task, keys } of teams) {
    expect(task).toMatch(/\.$/);
    expect(keys.length).toBeGreaterThan(1);
  }
  expect(teams[1]?.task).toContain(String(new Board(figureCount).goal));
  expect(cleaver.keys).toEqual([]);
});

test("the clock runs down, and says how many flags are missing", () => {
  const { round, details, pawns } = startRound(4);
  const { goal } = new Board(4);
  const readAt = (step: number) =>
    round.readMeter(createMoment(pawns, { step }));
  expect(readAt(0)).toEqual({
    value: `0:${rules.seconds}`,
    caption: `noch ${goal} Fähnchen`,
  });
  round.update({ ...details, flags: goal - 1 });
  expect(readAt(lastStep - 1)).toEqual({
    value: "0:01",
    caption: "noch 1 Fähnchen",
  });
  round.update({ ...details, flags: goal });
  expect(readAt(lastStep + 9)).toEqual({
    value: "0:00",
    caption: "alle drüben",
  });
});

describe("the cards", () => {
  const { round, pawns } = startRound(4);
  const describeWith = (
    position: number,
    pawn: Partial<Pawn>,
    changes: Partial<Moment> = {},
  ) => {
    const changed = pawns.map((other, index) =>
      index === position ? { ...other, ...pawn } : other,
    );
    return round.describePawn(position, createMoment(changed, changes));
  };
  const swing = (age: number, stuck = 0) => ({
    ride: { gauges: [], marks: [age, stuck, 0] },
  });

  test("say what the cleaver is up to", () => {
    const landed = rules.announceSteps + rules.fallSteps;
    expect(describeWith(0, {})).toBe("lauert");
    expect(describeWith(0, swing(3))).toBe("holt aus");
    expect(describeWith(0, swing(landed, 40))).toBe("steckt fest");
    expect(describeWith(0, swing(landed + 1))).toBe("im Holz");
  });

  test("say how the runners are doing", () => {
    expect(describeWith(1, {})).toBe("rennt rüber");
    expect(describeWith(1, { loot: 1 })).toBe("mit Fähnchen");
    expect(describeWith(1, { slicedSteps: 9 })).toBe("in Scheiben");
    expect(describeWith(1, { staggerSteps: 4 })).toBe("stolpert");
    const over = { phase: "RANKING", winners: [1, 2, 3] } as const;
    expect(describeWith(1, {}, over)).toBe("noch ganz");
    expect(describeWith(0, {}, over)).toBe("stumpf");
  });
});

test("the others are guessed to go on, and nobody to strike", () => {
  const { round, pawns } = startRound(4);
  const [leader, runner] = pawns as [Pawn, Pawn];
  const guess = round.guessInput?.({
    ...leader,
    velocityX: 5 * rules.pace,
  });
  expect(guess?.x).toBeCloseTo(1);
  expect(guess).toMatchObject({ jump: false, shove: false });
  const stumbling = { ...runner, velocityX: 5, staggerSteps: 6 };
  expect(round.guessInput?.(stumbling).x).toBe(0);
});
