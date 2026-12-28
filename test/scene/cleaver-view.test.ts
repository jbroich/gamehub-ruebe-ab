import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  fieldOfView,
  gameShot,
} from "../../src/client/scene/cleaver/cleaver-scenery.ts";
import { spineY } from "../../src/client/scene/cleaver/measures.ts";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import { cleaver, flagX } from "../../src/shared/minigames/cleaver.ts";
import { bodyRadius } from "../../src/shared/movement.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.87;

test("runners and whoever sits on a cleaver are in the picture", () => {
  const camera = new MinigameCamera(fieldOfView);
  camera.show(gameShot);
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
  const farX = cleaver.halfWidth - bodyRadius;
  const farZ = cleaver.halfDepth - bodyRadius;
  for (const x of [-farX, 0, farX]) {
    for (const z of [-farZ, farZ]) {
      const feet = placeOf(x, 0, z);
      expect(feet.x).toBeGreaterThan(0.02);
      expect(feet.x).toBeLessThan(0.98);
      expect(feet.y).toBeLessThan(cardsBegin);
    }
  }
  // Nobody loses their head up there.
  const sitting = cleaver.hangingY + spineY + 1.9;
  const depth = cleaver.halfDepth - cleaver.blade.halfDepth;
  for (const x of [-flagX, 0, flagX]) {
    for (const z of [-depth, depth]) {
      expect(placeOf(x * 0.88, sitting, z).y).toBeGreaterThan(0.01);
    }
  }
});
