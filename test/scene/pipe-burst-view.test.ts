import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  MinigameCamera,
  type ScreenPlace,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  measureCellar,
  tankLevels,
} from "../../src/client/scene/pipe-burst/measures.ts";
import {
  fieldOfView,
  findGameShot,
} from "../../src/client/scene/pipe-burst/pipe-burst-scenery.ts";
import {
  directionOf,
  pipeBurst,
} from "../../src/shared/minigames/pipe-burst.ts";
import { bodyRadius } from "../../src/shared/movement.ts";

/** Where the cards begin, as a share of the picture. */
const cardsBegin = 0.86;

test.each([4, 6])("everything is in the picture with %d figures", (count) => {
  const measures = measureCellar(count);
  const { tank, arena } = measures;
  const camera = new MinigameCamera(fieldOfView);
  camera.show(findGameShot(measures));
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number): ScreenPlace => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
  for (const side of [-1, 1]) {
    for (const y of [tankLevels.fromY, tankLevels.toY]) {
      const outside = side * (tank.x + tank.radius);
      const { x, y: down } = placeOf(outside, y, tank.z + tank.radius);
      expect(x).toBeGreaterThan(0.01);
      expect(x).toBeLessThan(0.99);
      expect(down).toBeGreaterThan(0.05);
    }
    const front = arena.center.z + arena.halfDepth - bodyRadius;
    const corner = placeOf(side * (arena.halfWidth - bodyRadius), 0, front);
    expect(corner.x).toBeGreaterThan(0.01);
    expect(corner.x).toBeLessThan(0.99);
    expect(corner.y).toBeLessThan(cardsBegin);
  }
});

test.each([4, 6])("the pipe points to the tanks with %d figures", (count) => {
  const { joint, pipeLength, tank } = measureCellar(count);
  const { x, z } = directionOf(1);
  const [fromX, fromZ] = [tank.x - joint.x, tank.z - joint.z];
  // How far the middle of the tank is beside the way of the water.
  expect(Math.abs(fromX * z - fromZ * x)).toBeLessThan(tank.radius / 2);
  const distance = fromX * x + fromZ * z;
  expect(distance).toBeGreaterThan(pipeLength + pipeBurst.pipeRadius);
});
