import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  MinigameCamera,
  type ScreenPlace,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  dialPlace,
  door,
  safe,
} from "../../src/client/scene/safe-cracker/measures.ts";
import {
  fieldOfView,
  gameShot,
} from "../../src/client/scene/safe-cracker/safe-cracker-scenery.ts";
import { crackerX } from "../../src/shared/minigames/safe-cracker.ts";
import { bodyRadius } from "../../src/shared/movement.ts";

const camera = new MinigameCamera(fieldOfView);
camera.show(gameShot);
camera.advance(0, Infinity);

function placeOf(x: number, y: number, z: number): ScreenPlace {
  const place = { x: 0, y: 0 };
  expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
  return place;
}

/** Where the title and the cards are, as a share of the picture. */
const titleEnds = 0.147;
const cardsBegin = 0.86;

test("both doors and both ears are in the picture", () => {
  for (const side of [-1, 1]) {
    const outside = placeOf(side * (crackerX + bodyRadius), 0, 0.3);
    expect(outside.x).toBeGreaterThan(0.02);
    expect(outside.x).toBeLessThan(0.98);
    expect(outside.y).toBeLessThan(0.95);
    const top = placeOf(side * safe.x, door.y + door.height / 2, safe.frontZ);
    expect(top.y).toBeGreaterThan(titleEnds);
    const dial = placeOf(
      side * safe.x,
      door.y + dialPlace.y - dialPlace.radius,
      safe.frontZ,
    );
    expect(dial.y).toBeLessThan(cardsBegin);
  }
});

test("nobody stands in front of a dial", () => {
  const dialEnds = safe.x + dialPlace.radius;
  expect(crackerX - 2 * bodyRadius).toBeGreaterThan(dialEnds);
});
