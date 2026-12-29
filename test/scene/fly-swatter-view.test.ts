import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  createGameShot,
  fieldOfView,
} from "../../src/client/scene/fly-swatter/fly-swatter-scenery.ts";
import { standY } from "../../src/client/scene/fly-swatter/measures.ts";
import {
  MinigameCamera,
  type ScreenPlace,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  findCake,
  findStands,
} from "../../src/shared/minigames/fly-swatter.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
/** The lower edge of the news and the score. */
const signsEnd = 0.13;

test.each([2, 3, 4, 5, 6])("nothing is hidden by the signs (%i)", (count) => {
  const camera = new MinigameCamera(fieldOfView);
  camera.setAspect(16 / 9);
  camera.show(createGameShot(count));
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number): ScreenPlace => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
  const { halfWidth, halfDepth } = findCake(count);
  // Insects sit down a bit inside of the edge.
  for (let turn = 0; turn < 1; turn += 0.05) {
    const angle = turn * 2 * Math.PI;
    const { x, y } = placeOf(
      0.93 * halfWidth * Math.cos(angle),
      0,
      0.93 * halfDepth * Math.sin(angle),
    );
    expect(x).toBeGreaterThan(0.05);
    expect(x).toBeLessThan(0.95);
    expect(y).toBeGreaterThan(signsEnd + 0.05);
    expect(y).toBeLessThan(cardsBegin);
  }
  for (const { x, z } of findStands(count)) {
    // The face, a bit below the name.
    const face = placeOf(x, standY + 1.1, z);
    expect(face.y).toBeGreaterThan(signsEnd);
    expect(face.y).toBeLessThan(cardsBegin);
    expect(face.x).toBeGreaterThan(0.03);
    expect(face.x).toBeLessThan(0.97);
  }
});
