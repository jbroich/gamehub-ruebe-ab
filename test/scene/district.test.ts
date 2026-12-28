import { Frustum, Matrix4, Object3D, Vector3 } from "three";
import { beforeAll, expect, test } from "vitest";
import {
  districtCellOf,
  standingPlaceOn,
} from "../../src/client/scene/district-scene.ts";
import {
  buildDistrict,
  type District,
} from "../../src/client/scene/district/district.ts";
import {
  buildBundle,
  buildDie,
  buildFlag,
  buildHole,
  buildRing,
} from "../../src/client/scene/board/props.ts";
import {
  buildHandCart,
  buildItem,
  buildPuddle,
} from "../../src/client/scene/board/item-props.ts";
import { padSymbols } from "../../src/client/scene/district/pad-symbols.ts";
import { buildFigure } from "../../src/client/scene/figures/build-figure.ts";
import { figureDesigns } from "../../src/client/scene/figures/cast.ts";
import {
  Baker,
  type Batch,
  mostThings,
} from "../../src/client/scene/ink/baker.ts";
import { Part } from "../../src/client/scene/ink/parts.ts";
import { View } from "../../src/client/scene/view.ts";
import { itemKinds } from "../../src/shared/board.ts";
import { district as pads } from "../../src/shared/map.ts";

let district: District;
let batches: Batch[];
const baker = new Baker();

beforeAll(() => {
  district = buildDistrict();
  batches = baker.bake(district.root, {
    without: [district.flames, district.forklift],
    cellOf: districtCellOf,
  });
});

function partsOf(root: Object3D): Part[] {
  const parts: Part[] = [];
  root.traverse((object) => {
    if (object instanceof Part) parts.push(object);
  });
  return parts;
}

function countVisible(view: View): number {
  const { camera } = view;
  camera.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    ),
  );
  return batches.filter(({ geometry }) => {
    geometry.computeBoundingSphere();
    const sphere = geometry.boundingSphere;
    return sphere && frustum.intersectsSphere(sphere);
  }).length;
}

test("thousands of parts become few draw calls, and fewer close up", () => {
  expect(partsOf(district.root).length).toBeGreaterThan(2000);
  expect(batches.length).toBeLessThan(150);
  const view = new View();
  view.focusOn(standingPlaceOn(5));
  view.advance();
  expect(countVisible(view)).toBeLessThan(batches.length / 2);
});

test("baking neither loses nor invents a triangle", () => {
  const cornersOf = (geometry: Part["geometry"]) =>
    geometry.index?.count ?? geometry.getAttribute("position").count;
  const { flames, forklift } = district;
  const movable = new Set([flames, forklift].flatMap(partsOf));
  const built = partsOf(district.root).filter((part) => !movable.has(part));
  const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
  expect(sum(batches.map(({ geometry }) => cornersOf(geometry)))).toBe(
    sum(built.map(({ geometry }) => cornersOf(geometry))),
  );
});

test("every point has a place", () => {
  for (const { geometry } of batches) {
    for (const name of ["position", "normal"]) {
      const { array } = geometry.getAttribute(name);
      expect(array.every((value) => Number.isFinite(value))).toBe(true);
    }
  }
});

// Otherwise two things that touch could lose the thick line between them.
test("the numbers are enough for every thing on the board", () => {
  for (const design of Object.values(figureDesigns)) {
    baker.bake(buildFigure(design));
  }
  baker.bake(district.flames);
  baker.bake(district.forklift);
  // As much as six players need at most, see `BoardShow`.
  for (let player = 0; player < 6; player++) {
    baker.bake(buildFlag("#ffffff"));
  }
  for (let die = 0; die < 3; die++) baker.bake(buildDie());
  for (let bundle = 0; bundle < 10; bundle++) baker.bake(buildBundle());
  for (const prop of [buildRing(), buildHole()]) baker.bake(prop);
  for (const item of itemKinds) baker.bake(buildItem(item));
  for (const prop of [buildHandCart(), buildPuddle()]) baker.bake(prop);
  expect(baker.thingCount).toBeLessThanOrEqual(mostThings);
});

test("every pad of the map shows the symbol of its kind", () => {
  const parts = partsOf(district.root);
  for (const { x, y, z, kind } of pads) {
    const symbol = parts.find(
      (part) =>
        part.paint.drawing === padSymbols[kind] &&
        part.getWorldPosition(new Vector3()).distanceTo(new Vector3(x, y, z)) <
          0.2,
    );
    expect(symbol, `${kind} at ${x}, ${z}`).toBeDefined();
  }
});
