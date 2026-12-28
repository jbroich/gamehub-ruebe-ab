import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  MinigameCamera,
  type ScreenPlace,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  findDrain,
  gutter,
  tank,
} from "../../src/client/scene/pipe-burst/measures.ts";
import {
  fieldOfView,
  gameShot,
} from "../../src/client/scene/pipe-burst/pipe-burst-scenery.ts";
import {
  arena,
  directionOf,
  joints,
  pipeBurst,
} from "../../src/shared/minigames/pipe-burst.ts";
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

test("both tanks and everything that is pushed are in the picture", () => {
  for (const side of [-1, 1]) {
    const outside = side * (tank.x + tank.width / 2);
    for (const y of [tank.fromY, tank.toY]) {
      const { x } = placeOf(outside, y, tank.z + tank.depth / 2);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(1);
    }
    // How full a tank is may not hide behind the title.
    expect(placeOf(outside, tank.toY, tank.z).y).toBeGreaterThan(titleEnds);
  }
  joints.forEach((_, pipe) => {
    for (const side of [-1, 1] as const) {
      const { x, z } = findDrain(pipe, side);
      expect(placeOf(x, 0, z).y).toBeLessThan(cardsBegin);
    }
  });
});

test("nobody can walk out of the picture or into a tank", () => {
  const edgeX = arena.halfWidth - bodyRadius;
  const frontZ = arena.center.z + arena.halfDepth - bodyRadius;
  const corner = placeOf(edgeX, 0, frontZ);
  expect(corner.x).toBeLessThan(0.98);
  expect(corner.y).toBeLessThan(cardsBegin);
  expect(edgeX + bodyRadius).toBeLessThan(tank.x - tank.width / 2 + 0.15);
  expect(gutter.sideX).toBeLessThan(tank.x);
});

test("a pipe that rests ends above its drain", () => {
  joints.forEach((joint, pipe) => {
    for (const side of [-1, 1] as const) {
      const { x, z } = directionOf(side);
      const drain = findDrain(pipe, side);
      const length = pipeBurst.pipeLength;
      const distance = Math.hypot(
        joint.x + x * length - drain.x,
        joint.z + z * length - drain.z,
      );
      expect(distance).toBeLessThan(0.3);
    }
  });
});
