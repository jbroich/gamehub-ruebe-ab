import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  createGameShot,
  fieldOfView,
} from "../../src/client/scene/foreman/foreman-scenery.ts";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  endX,
  findDropX,
  findLaneZ,
  foreman,
  frontX,
} from "../../src/shared/minigames/foreman.ts";
import { countSmallerTeam } from "../../src/shared/minigames/teams.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.84;
const lanes = [...Array(foreman.laneCount).keys()].map(findLaneZ);

describe.each([4, 6])("with %i figures", (figureCount) => {
  const leaderCount = countSmallerTeam(figureCount);
  const camera = new MinigameCamera(fieldOfView);
  camera.show(createGameShot(leaderCount));
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };

  test("the whole crew is in the picture and above the cards", () => {
    for (const x of [endX, 0, frontX]) {
      for (const z of lanes) {
        const feet = placeOf(x, 0, z);
        expect(feet.y).toBeLessThan(cardsBegin);
        expect(placeOf(x, 2.4, z).y).toBeGreaterThan(0);
        expect(feet.x).toBeGreaterThan(0.02);
        expect(feet.x).toBeLessThan(0.98);
      }
    }
  });

  test("everybody sees who sits in the cabins, and what they drop", () => {
    for (let cabin = 0; cabin < leaderCount; cabin++) {
      for (const z of lanes) {
        const x = findDropX(cabin);
        const floor = placeOf(x, foreman.cabinHeight, z);
        const head = placeOf(x, foreman.cabinHeight + 2, z);
        const sign = placeOf(x, 0, z);
        for (const place of [floor, head, sign]) {
          expect(place.x).toBeGreaterThan(0);
          expect(place.x).toBeLessThan(0.97);
          expect(place.y).toBeGreaterThan(0.01);
          expect(place.y).toBeLessThan(cardsBegin + 0.05);
        }
        // The clock is in the upper right corner.
        expect(head.x < 0.88 || head.y > 0.15).toBe(true);
      }
    }
  });
});
