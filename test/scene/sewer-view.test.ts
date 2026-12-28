import { Object3D, Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import { Course, straightAhead } from "../../src/client/scene/sewer/course.ts";
import {
  fieldOfView,
  gameShot,
} from "../../src/client/scene/sewer/sewer-scenery.ts";
import {
  Canal,
  findCanalHalfWidth,
  findRowZ,
  sewer,
} from "../../src/shared/minigames/sewer.ts";
import { bodyRadius, stepsPerSecond } from "../../src/shared/movement.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
const lastRow = sewer.rowCount - 1;

describe.each([2, 4, 5, 6])("while %i figures surf", (figureCount) => {
  const halfWidth = findCanalHalfWidth(figureCount);
  const camera = new MinigameCamera(fieldOfView);
  camera.show(gameShot);
  camera.advance(0, Infinity);
  const placeOf = (position: Vector3) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(position, place)).toBe(true);
    return place;
  };

  test("everybody is in the picture and above the cards", () => {
    for (const side of [-1, 1]) {
      const x = side * (halfWidth - bodyRadius);
      for (const row of [0, lastRow]) {
        const z = findRowZ(row);
        const feet = placeOf(new Vector3(x, 0, z + bodyRadius));
        expect(feet.y).toBeLessThan(cardsBegin);
        // The tallest one, with the name above, at the highest point of a jump.
        const name = placeOf(new Vector3(x, 1.35 + 2.4, z));
        expect(name.y).toBeGreaterThan(0);
        for (const { x: across } of [feet, name]) {
          expect(across).toBeGreaterThan(0.02);
          expect(across).toBeLessThan(0.98);
        }
      }
    }
  });

  test("nobody hides what is coming before it is about to arrive", () => {
    const canal = new Canal(1, figureCount);
    const speed = canal.speedAt(30 * stepsPerSecond);
    for (const row of [0, lastRow]) {
      const z = findRowZ(row);
      const head = placeOf(new Vector3(0, 2.1, z));
      // The top of a beam, the lowest thing that is worth jumping.
      let ahead = 0;
      while (placeOf(new Vector3(0, 0.5, z - ahead)).y > head.y) ahead += 0.25;
      expect(ahead / speed).toBeLessThan(0.75);
    }
  });
});

describe("the course", () => {
  const canal = new Canal(3, 4);
  const course = new Course(canal, 76);
  const placeAt = (distance: number, x: number, ahead: number) => {
    const thing = new Object3D();
    course.follow(distance);
    course.place(thing, x, 0, ahead);
    return thing;
  };

  test("is straight where the rules decide", () => {
    for (let distance = 0; distance < 400; distance += 23) {
      for (const ahead of [-findRowZ(lastRow), 0, 2, straightAhead]) {
        const { position, rotation } = placeAt(distance, 1.5, ahead);
        expect(position.x).toBeCloseTo(1.5);
        expect(position.z).toBeCloseTo(-ahead);
        expect(rotation.y).toBeCloseTo(0);
      }
    }
  });

  test("bends further ahead, to the side the rules say", () => {
    let sharpest = 0;
    for (let distance = 0; distance < 500; distance += 5) {
      let turn = 0;
      for (let ahead = straightAhead; ahead < 25; ahead++) {
        turn += canal.bendAt(distance + ahead);
      }
      const { x } = placeAt(distance, 0, 26).position;
      if (Math.abs(turn) > 6) expect(Math.sign(x)).toBe(Math.sign(turn));
      sharpest = Math.max(sharpest, Math.abs(x));
    }
    expect(sharpest).toBeGreaterThan(1.5);
  });

  test("moves evenly, without a jump", () => {
    let before = placeAt(100, 2, 40).position;
    for (let distance = 100.2; distance < 140; distance += 0.2) {
      const now = placeAt(distance, 2, 40).position;
      expect(now.distanceTo(before)).toBeLessThan(0.6);
      before = now;
    }
  });
});
