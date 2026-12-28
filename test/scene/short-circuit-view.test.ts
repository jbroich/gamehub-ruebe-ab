import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  MinigameCamera,
  type ScreenPlace,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import { openShareAt } from "../../src/client/scene/short-circuit/barrier.ts";
import {
  fieldOfView,
  gameShot,
} from "../../src/client/scene/short-circuit/short-circuit-scenery.ts";
import {
  findSchedule,
  isBarrierOpen,
  roomHalfDepth,
  roomHalfWidth,
} from "../../src/shared/minigames/short-circuit.ts";
import { bodyRadius } from "../../src/shared/movement.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;

test("the whole floor and everybody on it is in the picture", () => {
  const camera = new MinigameCamera(fieldOfView);
  camera.show(gameShot);
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number): ScreenPlace => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
  const outermost = roomHalfWidth - bodyRadius;
  for (const x of [-outermost, 0, outermost]) {
    const front = placeOf(x, 0, roomHalfDepth);
    expect(front.y).toBeLessThan(cardsBegin);
    // With the name above the tallest one, who cannot jump here.
    const name = placeOf(x, 2.6, -roomHalfDepth + bodyRadius);
    expect(name.y).toBeGreaterThan(0);
    for (const place of [front, name]) {
      expect(place.x).toBeGreaterThan(0.01);
      expect(place.x).toBeLessThan(0.99);
    }
  }
});

test("the barrier looks open exactly when it is", () => {
  const round = { number: 1, startsAt: 300, endsAt: 500 };
  const { opensAt, closesAt } = findSchedule(round);
  for (let step = 200; step < 560; step++) {
    const share = openShareAt(round, step, false);
    if (share === 1) expect(isBarrierOpen(round, step)).toBe(true);
    if (step <= opensAt) expect(share).toBe(0);
  }
  expect(openShareAt(round, opensAt + 6, false)).toBe(1);
  // Down again before the next plates light up.
  expect(openShareAt(round, closesAt + 6, false)).toBe(0);
  expect(openShareAt(round, closesAt + 6, true)).toBe(1);
});
