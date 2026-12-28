import { describe, expect, test } from "vitest";
import { juicePress } from "../src/client/minigames/juice-press/juice-press.ts";
import type { Demo, Minigame } from "../src/client/minigames/minigame.ts";
import {
  type JuicePressDetails,
  readFlatSteps,
} from "../src/shared/minigames/juice-press.ts";
import type { MinigameRules } from "../src/shared/minigames/rules.ts";
import { type Pawn, stepsPerSecond } from "../src/shared/movement.ts";

/** Runs a demo from its beginning to its end. */
export function playDemo(
  demo: Demo,
  figureCount: number,
  own: number,
  watch: (pawns: readonly Pawn[], step: number, rules: MinigameRules) => void,
) {
  const round = demo.start(figureCount, own);
  let { pawns } = round.rules;
  for (let step = 1; step <= round.length; step++) {
    pawns = round.rules.step(pawns, round.steer(pawns, step), step);
    watch(pawns, step, round.rules);
  }
  return round;
}

const games: readonly (readonly [Minigame, readonly number[]])[] = [
  [juicePress, [4, 6]],
];

describe.each(games)("$title", (game, figureCounts) => {
  test("says how to win in a few words", () => {
    expect(game.goal?.length).toBeGreaterThan(10);
    expect(game.goal?.length).toBeLessThanOrEqual(60);
    expect(game.explanation.split(/[.!?] /).length).toBeLessThanOrEqual(2);
  });

  test("shows it in eight to fifteen seconds, to everybody", () => {
    for (const figureCount of figureCounts) {
      for (let own = -1; own < figureCount; own++) {
        const round = playDemo(game.demo as Demo, figureCount, own, () => {});
        expect(round.length).toBeGreaterThanOrEqual(8 * stepsPerSecond);
        expect(round.length).toBeLessThanOrEqual(15 * stepsPerSecond);
        // It only begins again, and never ends in between.
        expect(round.rules.isOver).toBe(false);
        if (own >= 0) expect(round.star).toBe(own);
        expect(round.captions.length).toBeGreaterThanOrEqual(2);
        expect(round.captions.length).toBeLessThanOrEqual(4);
        expect(round.captions[0]?.from).toBe(0);
        round.captions.forEach(({ from, text }, index) => {
          expect(text.length).toBeLessThanOrEqual(45);
          const next = round.captions[index + 1]?.from ?? round.length;
          // Long enough to read it.
          expect(next - from).toBeGreaterThan(1.8 * stepsPerSecond);
        });
      }
    }
  });
});

test("Saftpresse shows how somebody survives, and how not", () => {
  for (const figureCount of [4, 6]) {
    for (let own = 0; own < figureCount; own++) {
      const flat = new Set<number>();
      let juice = 0;
      let firstHit = Infinity;
      const demo = juicePress.demo as Demo;
      const { star } = demo.start(figureCount, own);
      playDemo(demo, figureCount, own, (pawns, step, rules) => {
        ({ juice } = rules.details as JuicePressDetails);
        if (readFlatSteps(pawns[star] as Pawn) === 1) {
          firstHit = Math.min(firstHit, step);
        }
        pawns.forEach((pawn, at) => {
          if (readFlatSteps(pawn) > 0) flat.add(at);
        });
      });
      expect(juice).toBeGreaterThan(0);
      const isOperator = star < figureCount / 3;
      // Whoever runs survives the first plate, and not the second one.
      if (!isOperator) expect(firstHit).toBeGreaterThan(200);
      if (!isOperator) expect(flat.has(star)).toBe(true);
    }
  }
});
