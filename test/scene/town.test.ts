import { Box3, Group, Matrix4, Ray, Vector3 } from "three";
import { expect, test } from "vitest";
import { standingPlaceOn } from "../../src/client/scene/district-scene.ts";
import { buildBorders } from "../../src/client/scene/district/borders.ts";
import {
  buildGround,
  horizon,
} from "../../src/client/scene/district/ground.ts";
import type { GroundDrawing } from "../../src/client/scene/district/ground-brush.ts";
import {
  coldStoreGround,
  marketGround,
  portGround,
} from "../../src/client/scene/district/ground-north.ts";
import {
  foodAlleyGround,
  greenhouseGround,
  scrapyardGround,
} from "../../src/client/scene/district/ground-south.ts";
import { buildHarbor } from "../../src/client/scene/district/harbor.ts";
import { buildTown } from "../../src/client/scene/district/town.ts";
import { Part } from "../../src/client/scene/ink/parts.ts";
import { turnLimits, View } from "../../src/client/scene/view.ts";
import { type Area, district as pads } from "../../src/shared/map.ts";

const { sideways, upwards } = turnLimits;
const looks = [
  [0, 0],
  ...[sideways.least, sideways.most].flatMap((side) => [
    [side, 0],
    [side, upwards.least],
    [side, upwards.most],
  ]),
] as const;

/** Every way to look at the board, from every pad and from above. */
function* lookAround(): Generator<{ view: View; pad: number | undefined }> {
  const view = new View();
  const places = [undefined, ...pads.keys()];
  for (const pad of places) {
    for (const [side = 0, up = 0] of looks) {
      if (pad === undefined) view.showOverview();
      else view.focusOn(standingPlaceOn(pad));
      view.turn(side, up);
      view.advance();
      yield { view, pad };
    }
  }
}

function partsOf(root: Group): Part[] {
  const parts: Part[] = [];
  root.updateWorldMatrix(true, true);
  root.traverse((object) => {
    if (object instanceof Part) parts.push(object);
  });
  return parts;
}

test("every pad lies on the ground of its own area", () => {
  const grounds: Partial<Record<Area, GroundDrawing>> = {
    MARKET: marketGround,
    COLD_STORE: coldStoreGround,
    PORT: portGround,
    GREENHOUSE: greenhouseGround,
    FOOD_ALLEY: foodAlleyGround,
    SCRAPYARD: scrapyardGround,
  };
  const root = new Group();
  buildGround(root);
  const parts = partsOf(root);
  for (const [number, { x, y, z, area }] of pads.entries()) {
    const drawing = grounds[area];
    // Along the border, the road of one area is already the ground of the next.
    if (!drawing || y > 0) continue;
    const { left, back, width, depth } = drawing.plot;
    expect(x, `pad ${number}`).toBeGreaterThan(left - 1.3);
    expect(x, `pad ${number}`).toBeLessThan(left + width + 1.3);
    expect(z, `pad ${number}`).toBeGreaterThan(back);
    expect(z, `pad ${number}`).toBeLessThan(back + depth);
    expect(parts.some((part) => part.paint.drawing === drawing)).toBe(true);
  }
});

test("the ground never ends before the picture does", () => {
  const root = new Group();
  buildGround(root);
  const ground = new Box3();
  for (const part of partsOf(root)) {
    part.geometry.computeBoundingBox();
    const box = part.geometry.boundingBox ?? new Box3();
    ground.union(box.clone().applyMatrix4(part.matrixWorld));
  }
  const corner = new Vector3();
  for (const { view, pad } of lookAround()) {
    const { camera } = view;
    for (const side of [-1, 1]) {
      for (const height of [-1, -0.5, 0]) {
        corner.set(side, height, 0.5).unproject(camera).sub(camera.position);
        const reach = -camera.position.y / corner.y;
        const x = camera.position.x + corner.x * reach;
        const z = camera.position.z + corner.z * reach;
        // Further away, the roofs of the town begin.
        if (corner.y >= 0 || z < horizon) continue;
        const place = `${x}, ${z} seen from pad ${pad}`;
        expect(Math.abs(x), place).toBeLessThan(ground.max.x);
        expect(z, place).toBeLessThan(ground.max.z);
      }
    }
  }
});

test("the town never stands between the camera and a pad", () => {
  const root = new Group();
  buildBorders(root);
  buildTown(root);
  buildHarbor(root);
  const obstacles = partsOf(root)
    .filter((part) => !part.isDecal)
    .map((part) => {
      part.geometry.computeBoundingBox();
      return {
        box: part.geometry.boundingBox ?? new Box3(),
        toPart: new Matrix4().copy(part.matrixWorld).invert(),
        part,
      };
    });
  const [ray, local] = [new Ray(), new Ray()];
  const [target, hit] = [new Vector3(), new Vector3()];
  for (const { view, pad } of lookAround()) {
    if (pad === undefined) continue;
    const { position } = view.camera;
    target.copy(standingPlaceOn(pad));
    const distance = target.distanceTo(position);
    ray.origin.copy(position);
    ray.direction.copy(target).sub(position).normalize();
    for (const { box, toPart, part } of obstacles) {
      local.copy(ray).applyMatrix4(toPart);
      if (!local.intersectBox(box, hit)) continue;
      hit.applyMatrix4(part.matrixWorld);
      const isBehind = hit.distanceTo(position) > distance;
      const place = part.getWorldPosition(new Vector3()).toArray();
      expect(isBehind, `pad ${pad} is hidden by something at ${place}`).toBe(
        true,
      );
    }
  }
});
