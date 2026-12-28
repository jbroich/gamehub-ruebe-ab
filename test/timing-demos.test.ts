import { expect, test } from "vitest";
import { floodlight } from "../src/client/minigames/floodlight/floodlight.ts";
import { juicePress } from "../src/client/minigames/juice-press/juice-press.ts";
import type { Demo } from "../src/client/minigames/minigame.ts";
import {
  countGuards,
  type FloodlightDetails,
  readThief,
} from "../src/shared/minigames/floodlight.ts";
import {
  type JuicePressDetails,
  readFlatSteps,
} from "../src/shared/minigames/juice-press.ts";
import type { MinigameRules } from "../src/shared/minigames/rules.ts";
import type { Pawn } from "../src/shared/movement.ts";

// What every demo has to be like is in demos.test.ts. Here is what these want to
// tell.

/** Runs a demo from its beginning to its end. */
function playDemo(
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

test("Flutlicht shows a crate that gets away, and somebody who does not", () => {
  for (const figureCount of [4, 5, 6]) {
    for (let own = 0; own < figureCount; own++) {
      const demo = floodlight.demo as Demo;
      const { star } = demo.start(figureCount, own);
      const isGuard = star < countGuards(figureCount);
      const story: string[] = [];
      let details: FloodlightDetails | undefined;
      playDemo(demo, figureCount, own, (pawns, _, rules) => {
        details = rules.details as FloodlightDetails;
        const { hasLoot, caughtSteps } = readThief(pawns[star] as Pawn);
        const now = caughtSteps > 0 ? "CAUGHT" : hasLoot ? "LOADED" : "FREE";
        if (!isGuard && story.at(-1) !== now) story.push(now);
      });
      expect(details?.caught).toBeGreaterThan(0);
      expect(details?.stolen).toBeGreaterThan(0);
      if (!isGuard) {
        expect(story.slice(0, 4)).toEqual(["FREE", "LOADED", "FREE", "CAUGHT"]);
      }
    }
  }
});
