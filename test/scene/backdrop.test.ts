import { PerspectiveCamera, Texture, Vector3 } from "three";
import { expect, test } from "vitest";
import { Backdrop } from "../../src/client/scene/ink/backdrop.ts";
import type { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import type { Drawing } from "../../src/client/scene/ink/paint.ts";

const drawing: Drawing = { width: 1, height: 1, draw: () => undefined };

function createBackdrop(reach?: { aside: number; above: number }) {
  const texture = new Texture();
  const materials = { textureOf: () => texture } as unknown as InkMaterials;
  const camera = new PerspectiveCamera(27.5, 16 / 9);
  camera.position.set(0, 11, 23);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld();
  const backdrop = new Backdrop(camera, drawing, materials, reach);
  const turnTo = (x: number) => {
    camera.lookAt(x, 1, 0);
    camera.updateMatrixWorld();
    backdrop.follow(camera, 0);
  };
  return { backdrop, texture, turnTo };
}

test("a wide sky passes by when the camera turns, and always faces it", () => {
  const { backdrop, texture, turnTo } = createBackdrop({ aside: 1, above: 0 });
  turnTo(0);
  expect(texture.offset.x).toBeCloseTo(0);
  turnTo(15);
  expect(texture.offset.x).toBeGreaterThan(0.1);
  const { mesh } = backdrop;
  const facing = new Vector3(0, 0, -1).applyQuaternion(mesh.quaternion);
  expect(Math.atan2(facing.x, -facing.z)).toBeCloseTo(Math.atan2(15, 23));
  expect(mesh.position.x).toBeGreaterThan(0);
});

test("a narrow one stays where it was drawn", () => {
  const { backdrop, texture, turnTo } = createBackdrop();
  turnTo(0);
  const before = backdrop.mesh.position.clone();
  turnTo(15);
  expect(texture.offset.x).toBe(0);
  expect(backdrop.mesh.position.distanceTo(before)).toBeCloseTo(0);
});
