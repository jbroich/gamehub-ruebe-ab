import { describe, expect, test } from "vitest";
import { guardDog } from "../src/client/minigames/guard-dog/guard-dog.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  createGuardDogRules,
  guardDog as rules,
  type GuardDogDetails,
  lastStep,
  Yard,
} from "../src/shared/minigames/guard-dog.ts";
import type { Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

function startRound(figureCount: number) {
  const { details, pawns } = createGuardDogRules({
    figureCount,
    random: createRandom(1),
  });
  const known = details as GuardDogDetails;
  return { round: guardDog.start(known, figureCount), details: known, pawns };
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
    { figureCount: 4, dogs: [0], thieves: [1, 2, 3] },
    { figureCount: 6, dogs: [0, 1], thieves: [2, 3, 4, 5] },
  ])("both know what to do ($figureCount)", (options) => {
    const { figureCount, dogs, thieves } = options;
    const { teams = [] } = startRound(figureCount).round;
    expect(teams.map(({ positions }) => positions)).toEqual([dogs, thieves]);
    for (const { name, task, keys } of teams) {
      expect(name).toBeTruthy();
      expect(task).toMatch(/\.$/);
      expect(keys.length).toBeGreaterThan(1);
    }
    expect(teams[1]?.task).toContain(String(new Yard(figureCount).plan.goal));
    // Otherwise, everybody would read the keys of both sides.
    expect(guardDog.keys).toEqual([]);
  });
});

test("the clock runs down, and says how many are still missing", () => {
  const { round, details, pawns } = startRound(4);
  const { goal } = new Yard(4).plan;
  const readAt = (step: number) =>
    round.readMeter(createMoment(pawns, { step }));
  expect(readAt(0)).toEqual({
    value: `0:${rules.seconds}`,
    caption: `noch ${goal} Würste`,
  });
  round.update({ ...details, barrows: [goal - 3, 2] });
  expect(readAt(lastStep - 1)).toEqual({
    value: "0:01",
    caption: "noch 1 Wurst",
  });
  round.update({ ...details, barrows: [goal, 2] });
  expect(readAt(lastStep + 20)).toEqual({
    value: "0:00",
    caption: "alles weg",
  });
});

describe("what the cards say", () => {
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
  const bend = { x: 0, z: 0.5, side: 1, halfTurns: 0 } as const;

  test("a dog hears what its chain is doing", () => {
    expect(describeWith(0, {})).toBe("schnüffelt");
    expect(describeWith(0, { z: 1.8 })).toBe("Kette gespannt");
    expect(describeWith(0, { leash: [bend], z: 1 })).toBe("verwickelt");
    expect(describeWith(0, { leash: [{ ...bend, side: 0 }] })).toBe(
      "verheddert",
    );
    expect(describeWith(0, { staggerSteps: 9 })).toBe("am Ende der Kette");
  });

  test("a thief counts sausages", () => {
    expect(describeWith(1, {})).toBe("leere Hände");
    expect(describeWith(1, { pullSteps: 4 })).toBe("zerrt");
    expect(describeWith(1, { loot: 1 })).toBe("1 Wurst dabei");
    expect(describeWith(1, { loot: 3 })).toBe("3 Würste dabei");
    expect(describeWith(1, { staggerSteps: rules.biteSteps })).toBe("gebissen");
    expect(describeWith(1, { staggerSteps: rules.tripSteps })).toBe(
      "liegt im Dreck",
    );
  });

  test("in the end, everybody hears how good they were", () => {
    const over = { phase: "RANKING", winners: [0] } as const;
    expect(describeWith(0, {}, over)).toBe("braver Hund");
    expect(describeWith(1, {}, over)).toBe("geht leer aus");
  });
});
