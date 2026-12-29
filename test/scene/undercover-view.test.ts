import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  createGameShot,
  findHouseZ,
  windowSize,
  windowY,
} from "../../src/client/scene/undercover/measures.ts";
import { fieldOfView } from "../../src/client/scene/undercover/undercover-scenery.ts";
import {
  createGround,
  createHiddenPawn,
} from "../../src/shared/minigames/undercover.ts";
import { cardsBegin, lookFrom } from "./look-from.ts";

describe.each([2, 3, 4, 5, 6])("with %i figures", (figureCount) => {
  const shot = createGameShot(figureCount);
  const placeOf = lookFrom(shot, fieldOfView);
  const { halfWidth, halfDepth } = createGround(figureCount);

  test("the whole square is between the signs of the page", () => {
    for (const side of [-1, 1]) {
      const corner = placeOf(side * halfWidth, 0, halfDepth);
      expect(corner.x).toBeGreaterThan(0.03);
      expect(corner.x).toBeLessThan(0.97);
      expect(corner.y).toBeLessThan(cardsBegin - 0.02);
      const back = placeOf(side * halfWidth, 1.7, -halfDepth);
      // Below the title, and below the time
      expect(back.y).toBeGreaterThan(0.2);
    }
  });

  test("the window is below the news", () => {
    const top = windowY + windowSize.height / 2;
    const { y } = placeOf(0, top, findHouseZ(figureCount));
    expect(y).toBeGreaterThan(0.11);
  });

  test("whoever has a mask is behind the camera, and so is their name", () => {
    const camera = new MinigameCamera(fieldOfView);
    camera.show(shot);
    camera.advance(0, Infinity);
    for (let position = 0; position < figureCount; position++) {
      const { x, y, z } = createHiddenPawn(position);
      const place = { x: 0, y: 0 };
      const head = new Vector3(x, y + 2, z);
      // Without a place, the frame draws neither a name nor a star.
      expect(camera.project(head, place)).toBe(false);
    }
  });
});
