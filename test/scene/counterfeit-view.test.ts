import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  fieldOfView,
  gameShot,
} from "../../src/client/scene/counterfeit/counterfeit-scenery.ts";
import {
  goalX,
  goalZ,
  note,
  signY,
  table,
} from "../../src/client/scene/counterfeit/measures.ts";
import {
  MinigameCamera,
  type ScreenPlace,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import { createSeatedPawns } from "../../src/shared/minigames/counterfeit.ts";

const camera = new MinigameCamera(fieldOfView);
camera.show(gameShot);
camera.advance(0, Infinity);

function placeOf(x: number, y: number, z: number): ScreenPlace {
  const place = { x: 0, y: 0 };
  expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
  return place;
}

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;

test("the own note is large, and no card covers it", () => {
  const top = placeOf(-note.width / 2, note.y + note.height / 2, note.z);
  const bottom = placeOf(note.width / 2, note.y - note.height / 2, note.z);
  expect(bottom.y).toBeLessThan(cardsBegin);
  expect(bottom.y - top.y).toBeGreaterThan(0.3);
  expect(bottom.x - top.x).toBeGreaterThan(0.35);
  // Between the fire and the case, both are visible, too.
  expect(placeOf(-goalX, note.y, note.z).x).toBeGreaterThan(0.1);
  expect(placeOf(goalX, note.y, note.z).x).toBeLessThan(0.9);
});

test("no card covers what is written on the two places", () => {
  const sign = placeOf(goalX, signY, goalZ + 0.6);
  expect(sign.y).toBeLessThan(cardsBegin);
});

test.each([2, 4, 6])("it hides nobody's face (%i)", (figureCount) => {
  const seats = createSeatedPawns(
    Array.from({ length: figureCount }, (_, place) => place),
  );
  const noteTop = placeOf(0, note.y + note.height / 2, note.z);
  for (const { x } of seats) {
    // Even Knarz has his mouth above that, and above the table.
    expect(placeOf(x, 0.55, 0).y).toBeLessThan(noteTop.y);
    const edge = placeOf(x, table.y, table.toZ);
    expect(placeOf(x, 0.55, 0.3).y).toBeLessThan(edge.y);
    const name = placeOf(x, 2.4, 0);
    expect(name.y).toBeGreaterThan(0.14);
    expect(name.x).toBeGreaterThan(0.03);
    expect(name.x).toBeLessThan(0.97);
  }
});
