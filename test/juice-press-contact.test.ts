import { describe, expect, test } from "vitest";
import {
  findOpening,
  findPlateY,
  plateY,
  tallest,
} from "../src/client/scene/juice-press/measures.ts";
import { createJuicePressBot } from "../src/server/minigames/juice-press-bot.ts";
import {
  arrangeAtPresses,
  countPresses,
  createJuicePressMove,
  createJuicePressRules,
  drawPlate,
  findHalfWidth,
  findHoles,
  findPressBelow,
  findWayToHole,
  guessInput,
  isLow,
  juicePress,
  readFlatSteps,
  readPress,
} from "../src/shared/minigames/juice-press.ts";
import { bodyRadius, idle, type Input } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { type Conditions, World } from "./network.ts";

// The owner said that this game "buggt sehr hart": steel went through people who
// lived, and people died in the light. These tests look at what pages show.

const near: Conditions = {
  delayMs: 8,
  jitterMs: 3,
  slowShare: 0,
  slowMs: 0,
};
const far: Conditions = { ...near, delayMs: 35, jitterMs: 8 };

/** So much of a body may be in the steel for a moment, in meters. */
const tolerance = 0.12;

/** Everybody plays over the network, and every page is looked at. */
function watchPages(figureCount: number, conditions: Conditions, seed: number) {
  const rules = createJuicePressRules({
    figureCount,
    random: createRandom(seed * 104_729),
  });
  const bots = Array.from({ length: figureCount }, (_, position) =>
    createJuicePressBot(() => rules.details, {
      position,
      strength: "AVERAGE",
      random: createRandom(seed * 7919 + position * 1013),
    }),
  );
  const { plates } = { plates: () => rules.details.plates };
  const world = new World({
    starts: rules.pawns,
    arena: {
      server: rules.step,
      page: () => createJuicePressMove(figureCount, plates),
    },
    conditions,
    guessInput,
    seed,
  });
  const inputs: Input[] = Array.from({ length: figureCount }, () => idle);
  world.readInput = (player) => inputs[player] ?? idle;
  const worst = { inSteel: 0, frames: 0, looks: 0 };
  const pressCount = countPresses(figureCount);
  world.onFrame = (player) => {
    const shown = arrangeAtPresses(world.shownBy(player), plates());
    const page = world.pages[player];
    if (shown.length === 0 || !page) return;
    const { own: step } = page.mirror.visibleSteps;
    inputs[player] = bots[player]?.(shown, Math.floor(step)) ?? idle;
    for (const [position, pawn] of shown.entries()) {
      if (position < pressCount || readFlatSteps(pawn) > 0) continue;
      const press = findPressBelow(pawn.x, figureCount);
      const operator = shown[press];
      if (!operator) continue;
      const state = readPress(operator);
      if (findPlateY(state, step) > 1.7) continue;
      worst.looks++;
      const way = findWayToHole(pawn, findHoles(shown, plates(), press));
      const inSteel = way + bodyRadius - juicePress.holeRadius;
      worst.inSteel = Math.max(worst.inSteel, inSteel);
      if (inSteel > tolerance) worst.frames++;
    }
  };
  while (!rules.isOver) world.run(50);
  return worst;
}

describe.each([4, 6])("with %i figures", (figureCount) => {
  test("the plate never goes through anybody who lives", () => {
    for (const seed of [1, 2]) {
      const { frames, looks } = watchPages(figureCount, near, seed);
      expect(looks).toBeGreaterThan(300);
      expect(frames / looks).toBeLessThan(0.002);
    }
  });

  test("not even if the connection is slow", () => {
    const { frames, looks } = watchPages(figureCount, far, 3);
    expect(frames / looks).toBeLessThan(0.01);
  });

  test("whoever is in the light when it falls lives, and nobody else", () => {
    const rules = createJuicePressRules({
      figureCount,
      random: createRandom(5),
    });
    const pressCount = countPresses(figureCount);
    let { pawns } = rules;
    let [safe, hit] = [0, 0];
    for (let step = 1; !rules.isOver; step++) {
      const wishes = pawns.map((_, position) => {
        // Back and forth, so that everybody is somewhere else every time.
        const isEven = Math.floor((step + 13 * position) / 37) % 2 === 0;
        const jump = position < pressCount && step % 2 === 0;
        return {
          ...idle,
          x: isEven ? 1 : -1,
          jump,
        };
      });
      const before = pawns;
      pawns = rules.step(pawns, wishes, step);
      for (const [position, pawn] of pawns.entries()) {
        const old = before[position];
        if (position < pressCount || !old) continue;
        const press = findPressBelow(old.x, figureCount);
        const state = readPress(pawns[press] ?? pawn);
        const isBite =
          state.phase === "FALLING" && state.phaseSteps === juicePress.biteStep;
        if (!isBite || readFlatSteps(old) > 0) continue;
        const holes = findHoles(pawns, rules.details.plates, press);
        const way = findWayToHole(pawn, holes);
        const isHit = readFlatSteps(pawn) > 0;
        if (isHit) hit++;
        else safe++;
        // The light on the floor, no more and no less.
        expect(isHit).toBe(way > juicePress.safeRadius);
      }
    }
    expect(safe).toBeGreaterThan(1);
    expect(hit).toBeGreaterThan(1);
  });

  test("all holes stay inside of their plate, wherever it is moved", () => {
    const { reach, holeRadius, halfDepth } = juicePress;
    const random = createRandom(4);
    for (let count = 0; count < 300; count++) {
      for (const { x, z } of drawPlate(random, 1 + (count % 3), figureCount)) {
        const halfWidth = findHalfWidth(figureCount);
        expect(Math.abs(x) + reach.x + holeRadius).toBeLessThan(halfWidth);
        expect(Math.abs(z) + reach.z + holeRadius).toBeLessThan(halfDepth);
      }
    }
  });
});

test("the plate reaches the heads when the rules decide, and not before", () => {
  const at = (
    phase: "FALLING" | "RISING" | "DOWN" | "UP",
    phaseSteps: number,
  ) =>
    ({
      phase,
      phaseSteps,
      x: 0,
      z: 0,
      velocityX: 0,
      velocityZ: 0,
      plate: 0,
      keys: 4,
    }) as const;
  const { biteStep, clearStep, fallSteps, riseSteps } = juicePress;
  expect(findPlateY(at("FALLING", biteStep), 1)).toBeGreaterThan(tallest);
  expect(findPlateY(at("FALLING", biteStep + 2), 1)).toBeLessThan(1.8);
  expect(findPlateY(at("RISING", clearStep + 1), 1)).toBeGreaterThan(1.9);
  expect(isLow(at("RISING", clearStep - 1))).toBe(true);
  expect(isLow(at("FALLING", biteStep - 1))).toBe(false);
  // Without any jump from one phase to the next.
  expect(findPlateY(at("DOWN", 0), 0.99)).toBeCloseTo(plateY.down, 0);
  expect(findPlateY(at("UP", 0), 0.99)).toBeCloseTo(plateY.up, 1);
  expect(findPlateY(at("RISING", riseSteps - 1), 0.5)).toBeLessThan(plateY.up);
  expect(findPlateY(at("FALLING", fallSteps - 1), 0.9)).toBeLessThan(1.2);
  expect(findOpening({ ...at("UP", 0), plate: 1 }, 0)).toBeLessThan(0.1);
  expect(findOpening(at("UP", 0), 0)).toBe(1);
  expect(findOpening({ ...at("UP", 9), plate: 1 }, 0)).toBe(1);
});
