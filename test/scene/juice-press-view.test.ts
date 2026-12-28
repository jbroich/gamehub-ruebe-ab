import { describe, expect, test } from "vitest";
import { Vector3 } from "three";
import {
  createGameShot,
  createIntroShot,
  fieldOfView,
} from "../../src/client/scene/juice-press/juice-press-scenery.ts";
import { findTankX } from "../../src/client/scene/juice-press/juice.ts";
import {
  findDrop,
  plateY,
} from "../../src/client/scene/juice-press/measures.ts";
import {
  countPresses,
  createJuicePressPawns,
  findHalfWidth,
  juicePress,
} from "../../src/shared/minigames/juice-press.ts";
import { cardsBegin, lookFrom, usualHeight } from "./look-from.ts";

/** The right edge of the explanation. */
const explanationEnds = 0.36;

describe.each([4, 6])("with %i figures", (figureCount) => {
  const halfWidth = findHalfWidth(figureCount) * countPresses(figureCount);
  const { halfDepth } = juicePress;

  test("everybody is in the picture, wherever they run", () => {
    const placeOf = lookFrom(createGameShot(figureCount), fieldOfView);
    const places = [
      ...createJuicePressPawns(figureCount),
      { x: -halfWidth, z: halfDepth },
      { x: halfWidth, z: halfDepth },
      { x: halfWidth, z: -halfDepth },
    ];
    for (const { x, z } of places) {
      const feet = placeOf(x, 0, z);
      expect(feet.x).toBeGreaterThan(0.03);
      expect(feet.x).toBeLessThan(0.97);
      expect(feet.y).toBeLessThan(cardsBegin);
      expect(feet.y - placeOf(x, usualHeight, z).y).toBeGreaterThan(0.09);
    }
    expect(placeOf(findTankX(figureCount) + 0.6, 1, 0).x).toBeLessThan(1);
  });

  test("a plate that hangs up there hides nobody below it", () => {
    const { position } = createGameShot(figureCount);
    const [, cameraY, cameraZ] = position;
    const eye = new Vector3(0, cameraY, cameraZ);
    const head = new Vector3(0, usualHeight + 0.3, -halfDepth + 0.5);
    // Where the line between both passes the front edge of the plate.
    const share = (eye.z - halfDepth) / (eye.z - head.z);
    const height = eye.y + (head.y - eye.y) * share;
    expect(height).toBeLessThan(plateY.up);
  });

  test("everybody finds themselves next to the explanation", () => {
    const placeOf = lookFrom(createIntroShot(figureCount), fieldOfView);
    for (const { x, z } of createJuicePressPawns(figureCount)) {
      expect(placeOf(x - 0.5, 0, z).x).toBeGreaterThan(explanationEnds);
      expect(placeOf(x + 0.5, 0, z).x).toBeLessThan(1);
      expect(placeOf(x, 0, z).y).toBeLessThan(cardsBegin);
    }
  });
});

test("a plate gives a jerk before it falls, and arrives in time", () => {
  const { fallSteps, riseSteps } = juicePress;
  expect(findDrop("UP", 50)).toBe(0);
  expect(findDrop("FALLING", 3)).toBeLessThan(0);
  expect(findDrop("FALLING", fallSteps - 1)).toBeLessThan(0.95);
  expect(findDrop("FALLING", fallSteps)).toBeCloseTo(1);
  expect(findDrop("DOWN", 4)).toBe(1);
  expect(findDrop("RISING", 0)).toBe(1);
  expect(findDrop("RISING", riseSteps)).toBeCloseTo(0);
});
