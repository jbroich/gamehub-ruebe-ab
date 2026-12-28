import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  createGameShot,
  fieldOfView,
} from "../../src/client/scene/rat-race/rat-race-scenery.ts";
import {
  MinigameCamera,
  type ScreenPlace,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import { noseLength, ratRace } from "../../src/shared/minigames/rat-race.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
/** As fast as a rat gets that is far behind and mad. */
const highestSpeed = 6.5 * (1 + ratRace.mostEnvy) * ratRace.madness.speed;
const usualSpeed = 6.5;

const camera = new MinigameCamera(fieldOfView);
camera.show(createGameShot(50));
camera.advance(0, Infinity);

function placeOf(x: number, y: number, z: number): ScreenPlace {
  const place = { x: 0, y: 0 };
  expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
  return place;
}

describe("while the own rat runs", () => {
  test("the whole yard is in the picture and above the cards", () => {
    for (const z of [-1, 1]) {
      const edge = z * (ratRace.halfDepth - 0.45);
      expect(placeOf(50, 0, edge).y).toBeLessThan(cardsBegin);
      // The tallest rider with a name above, on top of a jump.
      expect(placeOf(50, 1.4 + 2.4, edge).y).toBeGreaterThan(0);
      expect(placeOf(50, 0, edge).x).toBeGreaterThan(0.15);
    }
  });

  test("everything can be seen more than a second before it matters", () => {
    for (const z of [-3.4, 0, 3.4]) {
      let visible = 0;
      while (placeOf(50 + visible, 0.3, z).x < 0.98) visible += 0.1;
      const way = visible - noseLength;
      expect(way / usualSpeed).toBeGreaterThan(1.1);
      expect(way / highestSpeed).toBeGreaterThan(0.65);
    }
  });
});
