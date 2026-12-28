import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  createGameShot,
  fieldOfView,
} from "../../src/client/scene/last-order/last-order-scenery.ts";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import { planKitchen } from "../../src/shared/minigames/last-order.ts";
import { bodyRadius } from "../../src/shared/movement.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
/** The upper edge of something large above the largest head. */
const highest = 3.4;

test.each([2, 4, 5, 6])("everybody sees the whole kitchen (%i)", (count) => {
  const kitchen = planKitchen(count);
  const camera = new MinigameCamera(fieldOfView);
  camera.show(createGameShot(count));
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
  const farX = kitchen.halfWidth - bodyRadius;
  const farZ = kitchen.halfDepth - bodyRadius;
  for (const x of [-farX, 0, farX]) {
    for (const z of [-farZ, 0, farZ]) {
      const feet = placeOf(x, 0, z);
      expect(feet.x).toBeGreaterThan(0.02);
      expect(feet.x).toBeLessThan(0.98);
      expect(placeOf(x, highest, z).y).toBeGreaterThan(0.01);
    }
  }
  // What is on the counters is what everybody has to read.
  for (const { x, z } of kitchen.counters) {
    for (const side of [-1, 1]) {
      const slip = placeOf(x + side * 1.1, 0.6, z);
      expect(slip.x).toBeGreaterThan(0);
      expect(slip.x).toBeLessThan(1);
      expect(slip.y).toBeLessThan(cardsBegin);
    }
  }
  for (const { x, z } of kitchen.crates) {
    const middle = placeOf(x, 0.8, z);
    expect(middle.x).toBeGreaterThan(0.02);
    expect(middle.x).toBeLessThan(0.98);
  }
});
