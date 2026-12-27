import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  MinigameCamera,
  type ScreenPlace,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  fieldOfView,
  gameShot,
} from "../../src/client/scene/shredder/shredder-scenery.ts";
import {
  signDepth,
  visibleZ,
  warningSteps,
  warningZ,
} from "../../src/client/scene/shredder/warnings.ts";
import { longestGameSteps } from "../../src/server/minigames/frame.ts";
import {
  Belt,
  bladesZ,
  findHalfWidth,
  frontZ,
  shredder,
} from "../../src/shared/minigames/shredder.ts";
import { bodyRadius, stepsPerSecond } from "../../src/shared/movement.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
/** Half of the belt with four and with six figures */
const [usual, widest] = [findHalfWidth(4), findHalfWidth(6)];

const camera = new MinigameCamera(fieldOfView);
camera.show(gameShot);
camera.advance(0, Infinity);

function placeOf(x: number, y: number, z: number): ScreenPlace {
  const place = { x: 0, y: 0 };
  expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
  return place;
}

/** How long somebody at the front has from `z` until something touches them. */
function secondsFrom(z: number, kind: "CRATE" | "BARREL"): number {
  const size = kind === "CRATE" ? shredder.crate : shredder.barrel;
  const pace = kind === "BARREL" ? shredder.barrelSpeed : 1;
  const speed = new Belt(1, 6).speedAt(longestGameSteps) * pace;
  return (z - (frontZ + bodyRadius + size.halfDepth)) / speed;
}

describe("while everybody runs", () => {
  test("whoever is on the belt is in the picture and above the cards", () => {
    const outermost = widest - bodyRadius;
    for (const x of [-outermost, 0, outermost]) {
      for (const z of [bladesZ, 0, frontZ]) {
        const feet = placeOf(x, 0, z);
        expect(feet.y).toBeLessThan(cardsBegin);
        // The tallest one, with the name above, at the highest point of a jump.
        const name = placeOf(x, 1.35 + 2.6, z);
        expect(name.y).toBeGreaterThan(0);
        for (const { x: across } of [feet, name]) {
          expect(across).toBeGreaterThan(0.02);
          expect(across).toBeLessThan(0.98);
        }
      }
    }
  });

  test("signs are between the figures and the cards", () => {
    const lane = widest - shredder.laneWidth / 2;
    expect(warningZ - signDepth / 2).toBeGreaterThan(frontZ + bodyRadius);
    const nearest = placeOf(lane, 0, warningZ + signDepth / 2);
    expect(nearest.y).toBeLessThan(cardsBegin);
    expect(nearest.x).toBeLessThan(1);
  });

  test.each(["CRATE", "BARREL"] as const)(
    "a %s is announced in time, even at the highest speed",
    (kind) => {
      const pace = kind === "BARREL" ? shredder.barrelSpeed : 1;
      const speed = new Belt(1, 6).speedAt(longestGameSteps) * pace;
      const ahead = (speed * warningSteps) / stepsPerSecond;
      const announced = secondsFrom(shredder.entryZ + ahead, kind);
      // A quarter of a second to notice it, a third to press a key and jump, and
      // still some time for whoever wants to run around it.
      expect(announced).toBeGreaterThan(1);
      // The rules alone would leave less, and the picture almost nothing.
      expect(secondsFrom(shredder.entryZ, kind)).toBeLessThan(0.8);
      expect(secondsFrom(visibleZ, kind)).toBeLessThan(0.3);
    },
  );

  test("the sign only leaves once the thing itself is visible", () => {
    for (const { halfDepth, height } of [shredder.crate, shredder.barrel]) {
      const top = placeOf(0, height, visibleZ + halfDepth);
      expect(top.y).toBeLessThan(cardsBegin + 0.03);
    }
  });
});

describe("the camera", () => {
  test("shows both sides in every window", () => {
    const camera = new MinigameCamera(fieldOfView);
    camera.show(gameShot);
    for (const aspect of [21 / 9, 16 / 9, 4 / 3, 1, 9 / 16]) {
      camera.setAspect(aspect);
      camera.advance(0, Infinity);
      for (const side of [-1, 1]) {
        const place = { x: 0, y: 0 };
        camera.project(new Vector3(side * usual, 0, 5.5), place);
        expect(place.x).toBeGreaterThan(0);
        expect(place.x).toBeLessThan(1);
      }
    }
  });

  test("glides to its next shot and comes to rest there", () => {
    const camera = new MinigameCamera(fieldOfView);
    camera.show({ position: [0, 0, 10], target: [0, 0, 0] });
    // The first shot is there at once.
    expect(camera.advance(0.01, 3)).toBe(true);
    expect(camera.camera.position.toArray()).toEqual([0, 0, 10]);
    expect(camera.advance(0.01, 3)).toBe(false);

    camera.show({ position: [4, 0, 10], target: [0, 0, 0] });
    camera.advance(0.1, 3);
    const { x } = camera.camera.position;
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(4);
    for (let frame = 0; frame < 300; frame++) camera.advance(1 / 60, 3);
    expect(camera.camera.position.toArray()).toEqual([4, 0, 10]);
    expect(camera.advance(1 / 60, 3)).toBe(false);
  });

  test("stops shaking", () => {
    const camera = new MinigameCamera(fieldOfView);
    camera.show(gameShot);
    camera.advance(0, 1);
    camera.shake(0.1);
    camera.advance(0.02, 1);
    const still = new PerspectiveCamera().position.set(...gameShot.position);
    expect(camera.camera.position.distanceTo(still)).toBeGreaterThan(0.01);
    expect(camera.camera.position.distanceTo(still)).toBeLessThan(0.2);
    camera.advance(1, 1);
    expect(camera.camera.position.distanceTo(still)).toBe(0);
  });
});
