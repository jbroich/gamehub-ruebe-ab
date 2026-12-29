import { describe, expect, test } from "vitest";
import { foreman } from "../src/server/minigames/foreman.ts";
import { shredder } from "../src/server/minigames/shredder.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  type BeltThing,
  foreman as foremanRules,
  type Shift,
} from "../src/shared/minigames/foreman.ts";
import {
  type Belt,
  type BeltItem,
  shredder as shredderRules,
} from "../src/shared/minigames/shredder.ts";
import type { MinigameRules } from "../src/shared/minigames/rules.ts";
import { countSmallerTeam } from "../src/shared/minigames/teams.ts";
import {
  hasFallen,
  stepsPerSecond,
  walkSpeed,
} from "../src/shared/movement.ts";
import { createCarefulRunner } from "./belt-runner.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";

/** Whole shifts take a while on a busy computer. */
const range = (count: number) => Array.from({ length: count }, (_, i) => i);

const runTheShift =
  (position: number): Trick =>
  (rules) => {
    const { shift } = rules as MinigameRules & { shift: Shift };
    return createCarefulRunner(position, {
      along: "x",
      halfWidth: (foremanRules.laneCount * foremanRules.laneWidth) / 2,
      laneWidth: foremanRules.laneWidth,
      letsPass: true,
      // They also see what is about to land.
      thingsAt: (step) => shift.thingsAt(step).filter(({ y }) => y < 1.2),
      rollingSpeedOf: (thing, step) =>
        (thing as BeltThing).kind === "BARREL"
          ? shift.speedAt(step) * (foremanRules.barrelSpeed - 1)
          : 0,
    });
  };

describe("whoever never makes a mistake is still on the belt at the end", () => {
  test.each([
    { figureCount: 4, leaders: "AVERAGE" },
    { figureCount: 4, leaders: "STRONG" },
    { figureCount: 6, leaders: "AVERAGE" },
    { figureCount: 6, leaders: "STRONG" },
  ] as const)(
    "of Schichtleiter ($figureCount, $leaders)",
    ({ figureCount, leaders }) => {
      const leaderCount = countSmallerTeam(figureCount);
      const strengths = range(figureCount).map((position): BotStrength =>
        position < leaderCount ? leaders : "AVERAGE",
      );
      for (const seed of range(40)) {
        const { pawns, rules } = playWithBots(foreman, seed, strengths, {
          [leaderCount]: runTheShift(leaderCount),
        });
        const runner = pawns[leaderCount];
        expect(runner && hasFallen(runner), `round ${seed}`).toBe(false);
        expect(rules.rank()[0]).toContain(leaderCount);
      }
    },
  );
});

const runFromTheBlades =
  (position: number): Trick =>
  (rules) => {
    const { belt } = rules as MinigameRules & { belt: Belt };
    return createCarefulRunner(position, {
      along: "z",
      halfWidth: belt.halfWidth,
      laneWidth: shredderRules.laneWidth,
      thingsAt: (step) => belt.itemsAt(step),
      rollingSpeedOf: (thing, step) =>
        (thing as BeltItem).kind === "BARREL"
          ? belt.speedAt(step) * (shredderRules.barrelSpeed - 1)
          : 0,
    });
  };

describe("Häcksler only gets hopeless late and slowly", () => {
  test("the belt outruns the figures only after a usual game", () => {
    const { rules } = shredder.create({ figureCount: 4, random: () => 0.5 });
    const { belt } = rules as MinigameRules & { belt: Belt };
    const usual = 35 * stepsPerSecond;
    expect(belt.speedAt(usual)).toBeLessThan(walkSpeed);
    // Five seconds later, whoever runs still loses less than a hand per second.
    const later = usual + 5 * stepsPerSecond;
    expect(belt.speedAt(later) - walkSpeed).toBeLessThan(0.2);
  });

  test.each([4, 6])("whoever makes no mistake wins most (%i)", (count) => {
    const strengths = Array<BotStrength>(count).fill("AVERAGE");
    let wins = 0;
    let early = 0;
    for (const seed of range(40)) {
      const { pawns, rules, seconds } = playWithBots(
        shredder,
        seed,
        strengths,
        {
          0: runFromTheBlades(0),
        },
      );
      if (rules.rank()[0]?.includes(0)) wins++;
      else if (seconds < 32) early++;
      expect(pawns).toHaveLength(count);
    }
    // Others shove them now and then, and that is what the game is about.
    expect(wins / 40).toBeGreaterThan(0.6);
    expect(early / 40).toBeLessThan(0.1);
  });
});
