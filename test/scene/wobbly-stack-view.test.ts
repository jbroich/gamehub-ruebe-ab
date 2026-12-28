import { type Bone, type SkinnedMesh, Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  MinigameCamera,
  type ScreenPlace,
  type Shot,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import { Pieces } from "../../src/client/scene/minigame/pieces.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import {
  buildBarrel,
  buildBoard,
} from "../../src/client/scene/wobbly-stack/goods.ts";
import { Spill, type Bulk } from "../../src/client/scene/wobbly-stack/spill.ts";
import {
  fieldOfView,
  gameShot,
  introShot,
} from "../../src/client/scene/wobbly-stack/wobbly-stack-scenery.ts";
import {
  layerCount,
  stackSizes,
} from "../../src/shared/minigames/barrel-stack.ts";
import { createDuelists } from "../../src/shared/minigames/wobbly-stack.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
const { barrel, board, tray } = stackSizes;
const stackHeight = layerCount * (barrel.height + board.height) + tray.height;

function lookThrough(shot: Shot) {
  const camera = new MinigameCamera(fieldOfView);
  camera.show(shot);
  camera.advance(0, Infinity);
  return (x: number, y: number, z: number): ScreenPlace => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
}

describe("the camera", () => {
  test("shows the whole stack and both figures", () => {
    const placeOf = lookThrough(gameShot);
    expect(placeOf(0, stackHeight, 0).y).toBeGreaterThan(0.08);
    for (const { x, z } of createDuelists()) {
      expect(placeOf(x, 0, z).y).toBeLessThan(cardsBegin);
      for (const side of [-1, 1]) {
        const { x: across } = placeOf(x + side, 1, z);
        expect(across).toBeGreaterThan(0.03);
        expect(across).toBeLessThan(0.97);
      }
    }
    // The title is on the left, the news in the middle, the time on the right.
    const { x } = placeOf(-board.halfWidth, stackHeight, 0);
    expect(x).toBeGreaterThan(0.34);
  });

  test("leaves the upper left to the explanation", () => {
    const placeOf = lookThrough(introShot);
    const [first, second] = createDuelists();
    const head = placeOf(first?.x ?? 0, 1.6, first?.z ?? 0);
    expect(head.y).toBeGreaterThan(0.53);
    expect(placeOf(second?.x ?? 0, 0, 0).x).toBeLessThan(0.95);
    expect(placeOf(-board.halfWidth, 2, 0).x).toBeGreaterThan(0.36);
  });
});

function measure(build: (piece: Parameters<typeof buildBarrel>[0]) => void) {
  const pieces = new Pieces();
  pieces.add(build);
  pieces.bake(new Baker(), new InkMaterials());
  pieces.object.updateMatrixWorld(true);
  const [low, high] = [new Vector3(9, 9, 9), new Vector3(-9, -9, -9)];
  const point = new Vector3();
  for (const mesh of pieces.object.children[0]?.children as SkinnedMesh[]) {
    mesh.skeleton.update();
    const { count } = mesh.geometry.getAttribute("position");
    for (let index = 0; index < count; index++) {
      mesh.getVertexPosition(index, point);
      low.min(point);
      high.max(point);
    }
  }
  return { low, high };
}

test("barrels and boards are exactly as large as the rules say", () => {
  const drum = measure(buildBarrel);
  expect(drum.high.x).toBeCloseTo(barrel.radius, 1);
  expect(drum.high.y).toBeCloseTo(barrel.height, 1);
  expect(drum.low.y).toBeCloseTo(0, 1);
  const plank = measure(buildBoard);
  expect(plank.high.x).toBeCloseTo(board.halfWidth);
  expect(plank.high.y).toBeCloseTo(board.height);
});

describe("whatever lands on the floor", () => {
  const drum: Bulk = { halfWidth: 0.36, halfHeight: 0.43, restsOnSide: true };
  const plank: Bulk = { halfWidth: 1.4, halfHeight: 0.05, restsOnSide: false };

  function drop(bulk: Bulk) {
    const pieces = new Pieces();
    const joint: Bone = pieces.add(() => {});
    let landings = 0;
    const spill = new Spill(() => landings++);
    const fall = {
      flightAt: (seconds: number) => seconds,
      placeAt: (seconds: number) => ({
        x: seconds,
        y: 2 - 8 * seconds ** 2,
        angle: 1.9 * seconds,
      }),
    };
    spill.add(joint, bulk, fall, { z: 0, speedZ: 2, seconds: 0 });
    const heights: number[] = [];
    for (let frame = 0; frame < 240; frame++) {
      spill.advance(1 / 60);
      const middle = new Vector3(0, bulk.halfHeight, 0);
      heights.push(joint.localToWorld(middle).y);
      joint.updateMatrixWorld(true);
    }
    return { joint, landings, heights };
  }

  test("never sinks into it, and comes to rest", () => {
    for (const bulk of [drum, plank]) {
      const { landings, heights } = drop(bulk);
      expect(landings).toBe(1);
      expect(Math.min(...heights)).toBeGreaterThan(0.045);
      const resting = bulk.restsOnSide ? bulk.halfWidth : bulk.halfHeight;
      expect(heights.at(-1)).toBeCloseTo(resting, 1);
    }
  });

  test("a barrel rolls towards the camera", () => {
    const { joint } = drop(drum);
    expect(joint.position.z).toBeGreaterThan(1);
    expect(joint.rotation.x).toBeGreaterThan(1);
  });
});
