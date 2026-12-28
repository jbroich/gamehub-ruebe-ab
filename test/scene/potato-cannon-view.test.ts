import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  fieldOfView,
  gameShot,
} from "../../src/client/scene/potato-cannon/potato-cannon-scenery.ts";
import {
  createPotatoCannonRules,
  potatoCannon,
} from "../../src/shared/minigames/potato-cannon.ts";
import { bodyRadius } from "../../src/shared/movement.ts";
import { createRandom } from "../../src/shared/random.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
/** Everybody is a bit taller than two crates, and has a name above. */
const headHeight = 1.5;

const camera = new MinigameCamera(fieldOfView);
camera.show(gameShot);
camera.advance(0, Infinity);

function placeOf(x: number, y: number, z: number) {
  const place = { x: 0, y: 0 };
  expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
  return place;
}

describe("while everybody runs", () => {
  test("the whole yard is in the picture and above the cards", () => {
    const { left, wallX, halfDepth } = potatoCannon;
    for (const x of [left + bodyRadius, wallX - bodyRadius]) {
      for (const z of [bodyRadius - halfDepth, halfDepth - bodyRadius]) {
        const feet = placeOf(x, 0, z);
        expect(feet.y).toBeLessThan(cardsBegin);
        expect(feet.x).toBeGreaterThan(0.01);
        expect(placeOf(x, headHeight, z).y).toBeGreaterThan(0.1);
      }
    }
  });

  test.each([4, 6])("the gunners of %i figures are, too", (figureCount) => {
    const random = createRandom(1);
    const { pawns, yard } = createPotatoCannonRules({ figureCount, random });
    pawns.forEach(({ x, y, z }, position) => {
      if (!yard.isGunner(position)) return;
      const head = placeOf(x, y + headHeight, z);
      expect(head.x).toBeLessThan(0.98);
      // Below the clock in the upper right corner.
      expect(head.y).toBeGreaterThan(0.15);
    });
  });

  test("somebody who flies all the way back stays in the picture", () => {
    const { flight } = potatoCannon;
    const seconds = flight / 30;
    const peak = (30 * seconds * seconds) / 8;
    expect(placeOf(-0.6, peak + 1, 0).y).toBeGreaterThan(0);
  });
});
