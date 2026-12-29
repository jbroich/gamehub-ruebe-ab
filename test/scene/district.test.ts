import { Box3, Frustum, Group, Matrix4, Object3D, Ray, Vector3 } from "three";
import { beforeAll, expect, test } from "vitest";
import {
  districtCellOf,
  standingPlaceOn,
} from "../../src/client/scene/district-scene.ts";
import { fillAreas } from "../../src/client/scene/district/inside.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import {
  buildDistrict,
  type District,
} from "../../src/client/scene/district/district.ts";
import {
  buildBundle,
  buildDie,
  buildHole,
  buildRing,
  buildTurfSign,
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
    without: movableOf(district),
    cellOf: districtCellOf,
  });
});

/** Everything that is not baked together with the streets. */
const movableOf = ({ flames, forklift, movers }: District) => [
  flames,
  forklift,
  ...movers.map(({ object }) => object),
];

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
  expect(batches.length).toBeLessThan(200);
  const view = new View();
  view.focusOn(standingPlaceOn(5));
  view.advance();
  expect(countVisible(view)).toBeLessThan(batches.length / 2);
});

test("baking neither loses nor invents a triangle", () => {
  const cornersOf = (geometry: Part["geometry"]) =>
    geometry.index?.count ?? geometry.getAttribute("position").count;
  const movable = new Set(movableOf(district).flatMap(partsOf));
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
  for (const object of movableOf(district)) baker.bake(object);
  for (const pieces of buildDistrict().crowd.pieces) {
    pieces.bake(baker, new InkMaterials());
  }
  // As much as six players need at most, see `BoardShow`.
  for (let player = 0; player < 6; player++) {
    const look = { name: "KNARZ", color: "#ffffff" } as const;
    const { flag, tower } = buildTurfSign(look);
    for (const version of [flag, tower]) baker.bake(version);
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
    // That one is a stage with letters on it.
    if (kind === "START") continue;
    const symbol = parts.find(
      (part) =>
        part.paint.drawing === padSymbols[kind] &&
        part.getWorldPosition(new Vector3()).distanceTo(new Vector3(x, y, z)) <
          0.2,
    );
    expect(symbol, `${kind} at ${x}, ${z}`).toBeDefined();
  }
});

/** Tells for a point how far away the box around a part is. */
function measureDistances(parts: readonly Part[]) {
  const boxes = parts.map((part) => {
    part.updateWorldMatrix(true, false);
    part.geometry.computeBoundingBox();
    const box = part.geometry.boundingBox ?? new Box3();
    const toPart = part.matrixWorld.clone().invert();
    return { box, toPart, part };
  });
  const local = new Vector3();
  return (point: Vector3) =>
    boxes.map(({ box, toPart, part }) => ({
      part,
      distance: box.distanceToPoint(local.copy(point).applyMatrix4(toPart)),
    }));
}

/** Where somebody is who stands in the middle of a pad. */
function bodyOn({ x, y, z }: { x: number; y: number; z: number }): Vector3[] {
  return [0.35, 0.8, 1.3, 1.8].flatMap((height) =>
    [
      [0, 0],
      [0.45, 0],
      [-0.45, 0],
      [0, 0.4],
      [0, -0.4],
    ].map(
      ([across = 0, along = 0]) =>
        new Vector3(x + across, y + height, z + along),
    ),
  );
}

test("nobody on a pad stands inside of anything", () => {
  const solid = partsOf(district.root).filter(({ isDecal }) => !isDecal);
  const measure = measureDistances(solid);
  for (const [number, pad] of pads.entries()) {
    const hit = bodyOn(pad)
      .flatMap(measure)
      .find(({ distance }) => distance < 0.08);
    const place = hit?.part.getWorldPosition(new Vector3()).toArray();
    expect(place, `next to pad ${number}`).toBeUndefined();
  }
});

test("every pad lies on something", () => {
  // Only what is right below the pads, or it would take forever.
  const solid = partsOf(district.root).filter((part) => !part.isDecal);
  const measure = measureDistances(solid);
  for (const [number, { x, y, z }] of pads.entries()) {
    const below = new Vector3(x, y - 0.03, z);
    const ground = measure(below).filter(({ distance }) => distance < 0.15);
    // One of them is the plate itself, another one on a bridge its girder.
    const isOnBridge = pads[number]?.area === "CANAL" && y > 0;
    expect(ground.length, `below pad ${number}`).toBeGreaterThan(
      isOnBridge ? 2 : 1,
    );
  }
});

test("nothing that moves gets in the way of anybody, at any time", () => {
  const { movers } = district;
  // The builder uses them as they are, a page moves their baked copies.
  const start = movers.map(({ object }) => object.clone());
  for (let seconds = 0; seconds < 60; seconds += 3.7) {
    for (const { object, move } of movers) move(object, seconds);
    const parts = movers.flatMap(({ object }) => partsOf(object));
    const measure = measureDistances(parts.filter((part) => !part.isDecal));
    for (const [number, pad] of pads.entries()) {
      const nearest = Math.min(
        ...bodyOn(pad).flatMap((point) =>
          measure(point).map(({ distance }) => distance),
        ),
      );
      expect(nearest, `pad ${number} after ${seconds} s`).toBeGreaterThan(0.1);
    }
  }
  movers.forEach(({ object }, index) => {
    const before = start[index];
    if (!before) return;
    object.position.copy(before.position);
    object.quaternion.copy(before.quaternion);
    object.scale.copy(before.scale);
    object.visible = before.visible;
  });
});

/** The lines from every pad to the camera, close up and in the overview */
function findSightLines(): Ray[] {
  const overview = new View();
  overview.advance();
  return [...pads.entries()].flatMap(([number, { x, y, z }]) => {
    const close = new View();
    close.focusOn(standingPlaceOn(number));
    close.advance();
    const edge = Array.from({ length: 8 }, (_, corner) => {
      const angle = (corner / 8) * Math.PI * 2;
      return [Math.cos(angle) * 0.8, Math.sin(angle) * 0.8] as const;
    });
    return [[0, 0] as const, ...edge].flatMap(([across, along]) =>
      [overview, close].map(({ camera }) => {
        const from = new Vector3(x + across, y + 0.15, z + along);
        return new Ray(from, camera.position.clone().sub(from).normalize());
      }),
    );
  });
}

test("what the areas are full of hides no pad from the camera", () => {
  const areas = new Group();
  const movers = fillAreas(areas);
  const parts = partsOf(areas).filter(({ isDecal }) => !isDecal);
  const lines = findSightLines();
  const ray = new Ray();
  const hidden = parts.filter((part) => {
    part.updateWorldMatrix(true, false);
    part.geometry.computeBoundingBox();
    const box = part.geometry.boundingBox ?? new Box3();
    const toPart = part.matrixWorld.clone().invert();
    return lines.some((line) =>
      ray.copy(line).applyMatrix4(toPart).intersectsBox(box),
    );
  });
  expect(movers.length).toBeGreaterThan(0);
  const places = hidden.map((part) =>
    part
      .getWorldPosition(new Vector3())
      .toArray()
      .map((n) => n.toFixed(1))
      .join(" "),
  );
  expect(places).toEqual([]);
});

test("the neighbors stay off the pads and never hide them", () => {
  const { crowd } = district;
  const lines = findSightLines();
  const body = new Box3();
  const ground = new Vector3();
  expect(crowd.residents.length).toBeGreaterThanOrEqual(40);
  expect(crowd.residents.length).toBeLessThanOrEqual(62);
  for (let seconds = 0; seconds < 30; seconds += 1.7) {
    crowd.advance(1.7);
    for (const { place } of crowd.residents) {
      for (const [number, { x, y, z }] of pads.entries()) {
        if (Math.abs(y - place.y) > 0.8) continue;
        const distance = ground.set(x, place.y, z).distanceTo(place);
        expect(distance, `pad ${number}`).toBeGreaterThan(1.05);
      }
      body.min.set(place.x - 0.24, place.y, place.z - 0.24);
      body.max.set(place.x + 0.24, place.y + 1, place.z + 0.24);
      const isHiding = lines.some((line) => line.intersectsBox(body));
      expect(isHiding, place.toArray().join(" ")).toBe(false);
    }
  }
});
