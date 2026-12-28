import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  createGameShot,
  fieldOfView,
} from "../../src/client/scene/barrel-hockey/barrel-hockey-scenery.ts";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  barrelHockey,
  Rink,
} from "../../src/shared/minigames/barrel-hockey.ts";
import { bodyRadius } from "../../src/shared/movement.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;

test.each([4, 6])("the ice and both goals are in the picture (%i)", (count) => {
  const rink = new Rink({ figureCount: count, drops: [], goals: [] });
  const { halfWidth, halfDepth } = rink;
  const camera = new MinigameCamera(fieldOfView);
  camera.show(createGameShot(halfWidth));
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
  const farZ = halfDepth - bodyRadius;
  for (const x of [-halfWidth + bodyRadius, 0, halfWidth - bodyRadius]) {
    for (const z of [-farZ, 0, farZ]) {
      const feet = placeOf(x, 0, z);
      expect(feet.x).toBeGreaterThan(0.02);
      expect(feet.x).toBeLessThan(0.98);
      expect(feet.y).toBeLessThan(cardsBegin);
      expect(placeOf(x, 2, z).y).toBeGreaterThan(0.02);
    }
  }
  // Behind the line, everybody still sees that it went in.
  const inGoal = placeOf(halfWidth + barrelHockey.barrel.radius, 0.4, 0);
  expect(inGoal.x).toBeLessThan(1);
});
