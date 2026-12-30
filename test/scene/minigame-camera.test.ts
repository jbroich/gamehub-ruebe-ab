import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  MinigameCamera,
  type Shot,
} from "../../src/client/scene/minigame/minigame-camera.ts";

const shot: Shot = { position: [0, 5, 10], target: [0, 0, 0] };

/** Where something appears after the camera has got to its shot. */
function lookAt(changes: Partial<Shot>, [x, y, z]: [number, number, number]) {
  const camera = new MinigameCamera(40);
  camera.setAspect(16 / 9);
  camera.show({ ...shot, ...changes });
  camera.advance(0, Infinity);
  const place = { x: 0, y: 0 };
  camera.project(new Vector3(x, y, z), place);
  return place;
}

test("a wider picture moves everything closer to its middle", () => {
  const usual = lookAt({}, [3, 0, 0]);
  const wide = lookAt({ widening: 1.2 }, [3, 0, 0]);
  expect(wide.x - 0.5).toBeCloseTo((usual.x - 0.5) / 1.2);
  expect(lookAt({ widening: 1.2 }, [0, 0, 0]).y).toBeCloseTo(0.5);
});

test("a picture that leans to the right lifts what is on the right", () => {
  const usual = lookAt({}, [3, 0, 0]);
  expect(lookAt({ roll: 0.1 }, [3, 0, 0]).y).toBeLessThan(usual.y);
  expect(lookAt({ roll: 0.1 }, [-3, 0, 0]).y).toBeGreaterThan(usual.y);
});

test("gets there step by step, stays wide in other windows, and rests", () => {
  const camera = new MinigameCamera(40);
  camera.setAspect(16 / 9);
  camera.show(shot);
  camera.advance(0, Infinity);
  const { fov } = camera.camera;
  camera.show({ ...shot, widening: 1.2, roll: 0.1 });
  expect(camera.advance(0.1, 3)).toBe(true);
  const between = camera.camera.fov;
  expect(between).toBeGreaterThan(fov);
  for (let frame = 0; frame < 200; frame++) camera.advance(0.1, 3);
  const { fov: widest } = camera.camera;
  expect(widest).toBeGreaterThan(between);
  expect(camera.advance(0.1, 3)).toBe(false);
  camera.setAspect(16 / 9);
  expect(camera.camera.fov).toBeCloseTo(widest);
});

test("room above shifts the picture down, but only next to the thumbs", () => {
  const findMiddle = (aspect: number, roomAbove: number) => {
    const camera = new MinigameCamera(40);
    camera.roomAbove = roomAbove;
    camera.setAspect(aspect);
    camera.show(shot);
    camera.advance(0, Infinity);
    return camera.findPlace([0, 0, 0]);
  };
  expect(findMiddle(2.2, 0.07)?.x).toBeCloseTo(0.5);
  expect(findMiddle(2.2, 0.07)?.y).toBeCloseTo(0.57);
  expect(findMiddle(2.2, 0)?.y).toBeCloseTo(0.5);
  // Upright, there is more to see above and below anyway.
  expect(findMiddle(0.5, 0.07)?.y).toBeCloseTo(0.5);
});
