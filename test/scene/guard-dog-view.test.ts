import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  createGameShot,
  fieldOfView,
} from "../../src/client/scene/guard-dog/guard-dog-scenery.ts";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import { Yard } from "../../src/shared/minigames/guard-dog.ts";
import { bodyRadius } from "../../src/shared/movement.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;

describe.each([4, 6])("with %i figures", (figureCount) => {
  const { plan, dogCount } = new Yard(figureCount);
  const camera = new MinigameCamera(fieldOfView);
  camera.show(createGameShot(dogCount));
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };

  test("everybody is in the picture and above the cards", () => {
    const farX = plan.halfWidth - bodyRadius;
    const farZ = plan.halfDepth - bodyRadius;
    for (const x of [-farX, 0, farX]) {
      for (const z of [-farZ, 0, farZ]) {
        const feet = placeOf(x, 0, z);
        expect(feet.x).toBeGreaterThan(0.02);
        expect(feet.x).toBeLessThan(0.98);
        expect(feet.y).toBeLessThan(cardsBegin);
        expect(placeOf(x, 2, z).y).toBeGreaterThan(0.02);
      }
    }
  });

  test("trees and kennels are next to the title and the clock", () => {
    for (const { x, z } of [...plan.trees, ...plan.anchors]) {
      const top = placeOf(x, 2.9, z);
      const isBelow = top.y > 0.15;
      expect(isBelow || (top.x > 0.32 && top.x < 0.88)).toBe(true);
    }
  });
});
