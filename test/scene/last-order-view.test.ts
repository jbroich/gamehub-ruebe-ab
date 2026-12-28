import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  fieldOfView,
  gameShot,
} from "../../src/client/scene/last-order/last-order-scenery.ts";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  counters,
  hatches,
  lastOrder,
} from "../../src/shared/minigames/last-order.ts";
import { bodyRadius } from "../../src/shared/movement.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
/** The upper edge of a slip above the largest head. */
const slipTop = 3.5;

test("everybody and every slip is in the picture", () => {
  const camera = new MinigameCamera(fieldOfView);
  camera.show(gameShot);
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
  const farX = lastOrder.halfWidth - bodyRadius;
  const farZ = lastOrder.halfDepth - bodyRadius;
  for (const x of [-farX, 0, farX]) {
    for (const z of [-farZ, 0, farZ]) {
      const feet = placeOf(x, 0, z);
      expect(feet.x).toBeGreaterThan(0.02);
      expect(feet.x).toBeLessThan(0.98);
      expect(feet.y).toBeLessThan(cardsBegin);
      expect(placeOf(x, slipTop, z).y).toBeGreaterThan(0.01);
    }
  }
  for (const { x, z } of counters) {
    expect(placeOf(x, 0.5, z).y).toBeLessThan(cardsBegin);
  }
  for (const { x, z } of hatches) {
    const middle = placeOf(x, 1.5, z);
    expect(middle.x).toBeGreaterThan(0);
    expect(middle.x).toBeLessThan(1);
  }
});
