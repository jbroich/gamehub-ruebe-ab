import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  fieldOfView,
  createGameShot,
} from "../../src/client/scene/black-ice/black-ice-scenery.ts";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  blackIce,
  createBlackIceRules,
} from "../../src/shared/minigames/black-ice.ts";
import { createRandom } from "../../src/shared/random.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
/** The title covers the picture up to here. */
const title = { right: 0.38, bottom: 0.13 };
/** Everybody is a bit taller than two crates, and has a name above. */
const headHeight = 1.45;

function createView(figureCount: number) {
  const camera = new MinigameCamera(fieldOfView);
  camera.show(createGameShot(figureCount));
  camera.advance(0, Infinity);
  return (x: number, y: number, z: number) => placeOf(camera, x, y, z);
}

function placeOf(camera: MinigameCamera, x: number, y: number, z: number) {
  const place = { x: 0, y: 0 };
  expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
  return place;
}

describe.each([2, 3, 4, 5, 6])("with %i figures", (figureCount) => {
  const { pawns } = createBlackIceRules({
    figureCount,
    random: createRandom(1),
  });

  const placeOf = createView(figureCount);

  test("everybody is in the picture, and nobody behind the title", () => {
    for (const { x, z } of pawns) {
      const feet = placeOf(x, 0, z);
      const head = placeOf(x, headHeight, z);
      expect(feet.y).toBeLessThan(cardsBegin + 0.05);
      expect(head.y).toBeGreaterThan(0.04);
      expect(feet.x).toBeGreaterThan(0.06);
      expect(feet.x).toBeLessThan(0.94);
      if (head.x < title.right)
        expect(head.y).toBeGreaterThan(title.bottom - 0.03);
    }
  });
});

test("the whole plate is visible above the cards", () => {
  const placeOf = createView(4);
  const { plateRadius } = blackIce;
  expect(placeOf(0, 0, plateRadius).y).toBeLessThan(cardsBegin);
  expect(placeOf(0, 0, -plateRadius).y).toBeGreaterThan(0.05);
  expect(placeOf(plateRadius, 0, 0).x).toBeLessThan(0.95);
});
