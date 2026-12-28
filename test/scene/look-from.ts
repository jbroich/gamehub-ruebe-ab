import { Vector3 } from "three";
import { expect } from "vitest";
import {
  MinigameCamera,
  type Shot,
} from "../../src/client/scene/minigame/minigame-camera.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
export const cardsBegin = 0.86;
/** Everybody is about this tall, in meters. */
export const usualHeight = 1.7;

/** Returns a function that says where something appears in this shot. */
export function lookFrom(shot: Shot, fieldOfView: number) {
  const camera = new MinigameCamera(fieldOfView);
  camera.show(shot);
  camera.advance(0, Infinity);
  return (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
}

/** Returns how large somebody is in the picture, from the feet to the head. */
export function expectToBeVisible(
  placeOf: ReturnType<typeof lookFrom>,
  x: number,
  z: number,
): number {
  const feet = placeOf(x, 0, z);
  const head = placeOf(x, usualHeight, z);
  expect(feet.y).toBeLessThan(cardsBegin + 0.01);
  expect(head.y).toBeGreaterThan(0.02);
  for (const place of [feet, head]) {
    expect(place.x).toBeGreaterThan(0.03);
    expect(place.x).toBeLessThan(0.97);
  }
  return feet.y - head.y;
}
