import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  createGameShot,
  fieldOfView,
} from "../../src/client/scene/scrap-magnet/scrap-magnet-scenery.ts";
import {
  createScrapMagnetRules,
  scrapMagnet as rules,
} from "../../src/shared/minigames/scrap-magnet.ts";
import { bodyRadius } from "../../src/shared/movement.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
const headHeight = 1.5;

const corners = [-1, 1].flatMap((sideX) =>
  [-1, 1].map((sideZ) => [sideX, sideZ] as const),
);

describe.each([4, 6])("while %i figures play", (figureCount) => {
  const { yard } = createScrapMagnetRules({ figureCount, random: () => 0.5 });
  const { halfWidth, halfDepth } = yard.plan;
  const camera = new MinigameCamera(fieldOfView);
  camera.show(createGameShot(yard));
  camera.advance(0, Infinity);

  function placeOf(x: number, y: number, z: number) {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  }

  test("the whole yard is in the picture and above the cards", () => {
    for (const [sideX, sideZ] of corners) {
      const x = sideX * (halfWidth - bodyRadius);
      const z = sideZ * (halfDepth - bodyRadius);
      const feet = placeOf(x, 0, z);
      expect(feet.y).toBeLessThan(cardsBegin);
      expect(feet.x).toBeGreaterThan(0.02);
      expect(feet.x).toBeLessThan(0.98);
      expect(placeOf(x, headHeight, z).y).toBeGreaterThan(0.12);
    }
  });

  test("whoever rides on the magnet never leaves the picture", () => {
    const deck = rules.hoverHeight + rules.plateHeight;
    for (const [sideX, sideZ] of corners) {
      const x = sideX * yard.craneHalfWidth;
      const z = sideZ * yard.craneHalfDepth;
      const head = placeOf(x, deck + headHeight, z);
      expect(head.y).toBeGreaterThan(0.03);
      expect(head.x).toBeGreaterThan(0.02);
      expect(head.x).toBeLessThan(0.98);
    }
  });

  test("nobody who hangs there touches the ground with their head", () => {
    expect(rules.hoverHeight).toBeGreaterThan(headHeight + 0.4);
  });
});
