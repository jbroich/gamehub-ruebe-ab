import { type SkinnedMesh, Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  MinigameCamera,
  type ScreenPlace,
  type Shot,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  fieldOfView,
  frameStart,
  frameTowers,
} from "../../src/client/scene/crate-craze/shots.ts";
import { cratesPerTower } from "../../src/client/scene/crate-craze/crate-craze-scenery.ts";
import { Crates } from "../../src/client/scene/crate-craze/crates.ts";
import { Debris } from "../../src/client/scene/crate-craze/debris.ts";
import { LooseCrates } from "../../src/client/scene/crate-craze/loose-crates.ts";
import { Weather } from "../../src/client/scene/crate-craze/weather.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import { Pieces } from "../../src/client/scene/minigame/pieces.ts";
import {
  crateCraze,
  createCrateCrazeRules,
  findFoot,
} from "../../src/shared/minigames/crate-craze.ts";
import { crateSizes } from "../../src/shared/minigames/crate-tower.ts";
import { idle } from "../../src/shared/movement.ts";
import { createRandom } from "../../src/shared/random.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
/** The tallest one, up to the name above. */
const figureHeight = 2.28;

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

const halfWidthOf = (figureCount: number) =>
  findFoot(figureCount - 1, figureCount).x + 1.75;

describe("the camera", () => {
  test.each([2, 3, 4, 5, 6])(
    "shows all %i figures, however high they are",
    (figureCount) => {
      const { gap, largestReach } = crateCraze;
      const random = createRandom(figureCount);
      for (let round = 0; round < 60; round++) {
        const tops = Array.from({ length: figureCount }, () => 8 * random());
        const shot = frameTowers(tops, halfWidthOf(figureCount));
        const placeOf = lookThrough(shot);
        tops.forEach((top, position) => {
          const { x, z } = findFoot(position, figureCount);
          for (const side of [-1, 1]) {
            const swing = x + side * (largestReach + 0.5);
            const height = top + gap + crateSizes.USUAL.height;
            const feet = placeOf(swing, height, z);
            const head = placeOf(swing, height + figureHeight, z);
            expect(feet.x).toBeGreaterThan(0);
            expect(feet.x).toBeLessThan(1);
            expect(feet.y).toBeLessThan(cardsBegin);
            // Below the title and the news.
            expect(head.y).toBeGreaterThan(0.06);
          }
          // Whoever lands stands above the cards, too.
          expect(placeOf(x, top, z).y).toBeLessThan(cardsBegin);
        });
      }
    },
  );

  test("keeps the figures large enough to recognize them", () => {
    const sizeAt = (tops: number[]) => {
      const placeOf = lookThrough(frameTowers(tops, halfWidthOf(tops.length)));
      return placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
    };
    // At 720 pixels, more than 130 at first and never less than 80.
    expect(sizeAt([0, 0, 0, 0, 0, 0])).toBeGreaterThan(0.18);
    expect(sizeAt([4, 5, 5, 4, 5, 5])).toBeGreaterThan(0.15);
    expect(sizeAt([0, 7, 5, 6, 2, 3])).toBeGreaterThan(0.11);
  });

  test("leaves the upper left to the explanation", () => {
    for (const figureCount of [2, 4, 6]) {
      const placeOf = lookThrough(frameStart(halfWidthOf(figureCount)));
      const { x, z } = findFoot(0, figureCount);
      expect(placeOf(x, 0, z).y).toBeLessThan(cardsBegin);
      const head = placeOf(x, 1.7, z);
      const isBesideIt = head.x > 0.37;
      expect(isBesideIt || head.y > 0.53).toBe(true);
    }
  });
});

test("nobody ever needs more crates than there are", () => {
  for (let seed = 0; seed < 40; seed++) {
    const random = createRandom(seed);
    const rules = createCrateCrazeRules({ figureCount: 1, random });
    let { pawns } = rules;
    for (let step = 1; !rules.isOver; step++) {
      // Nobody is faster than whoever hammers on the key.
      pawns = rules.step(pawns, [{ ...idle, jump: step % 2 === 0 }], step);
    }
    const { drops, kinds } = rules.yard;
    const used = kinds.slice(0, drops[0]?.length);
    for (const kind of ["FLAT", "USUAL", "TALL"]) {
      const count = used.filter((other) => other === kind).length;
      expect(count).toBeLessThanOrEqual(cratesPerTower);
    }
  }
});

function findVisible(pieces: Pieces) {
  const [surface] = pieces.object.children;
  const [mesh] = (surface?.children ?? []) as SkinnedMesh[];
  const joints = mesh?.skeleton.bones ?? [];
  return joints.filter(({ scale }) => scale.x > 0);
}

test("a crate is exactly as large as the rules say", () => {
  for (const kind of ["FLAT", "USUAL", "TALL"] as const) {
    const pieces = new Pieces();
    const crates = new Crates(pieces, 1);
    pieces.bake(new Baker(), new InkMaterials());
    crates.begin();
    const joint = crates.show(kind, { x: 0, y: 0, angle: 0 }, 0);
    crates.finish();
    expect(findVisible(pieces)).toEqual([joint]);
    pieces.object.updateMatrixWorld(true);
    const { halfWidth, height } = crateSizes[kind];
    const point = new Vector3();
    let [widest, highest, lowest] = [0, 0, 0];
    const surfaces = pieces.object.children[0]?.children as SkinnedMesh[];
    for (const mesh of surfaces) {
      const { bones } = mesh.skeleton;
      mesh.skeleton.update();
      const { count } = mesh.geometry.getAttribute("position");
      for (let index = 0; index < count; index++) {
        const bone = mesh.geometry.getAttribute("skinIndex").getX(index);
        if (bones[bone] !== joint) continue;
        mesh.getVertexPosition(index, point);
        widest = Math.max(widest, Math.abs(point.x));
        highest = Math.max(highest, point.y);
        lowest = Math.min(lowest, point.y);
      }
    }
    expect(widest).toBeCloseTo(halfWidth, 1);
    expect(highest).toBeCloseTo(height, 1);
    expect(lowest).toBeCloseTo(0, 1);
  }
});

test("a tower that falls bursts on the ground, and the mess goes away", () => {
  const pieces = new Pieces();
  const crates = new Crates(pieces, 8);
  const flying = new Pieces();
  const debris = new Debris(flying);
  for (const group of [pieces, flying]) {
    group.bake(new Baker(), new InkMaterials());
  }
  const loose = new LooseCrates();
  const collapse = {
    step: 1,
    joint: 2,
    side: 1,
    pieces: Array.from({ length: 6 }, (_, index) => ({
      kind: "USUAL" as const,
      seat: { x: 0, y: 1 + index / 2, angle: 0 },
    })),
  };
  loose.drop(collapse, { x: 0, z: 0 }, 0);
  // Whoever opens the page a minute later sees nothing of it.
  loose.drop(collapse, { x: 5, z: 0 }, 60);
  const counts: number[] = [];
  let mostScraps = 0;
  for (let frame = 0; frame < 60 * 5; frame++) {
    crates.begin();
    loose.advance(1 / 60, crates, debris);
    crates.finish();
    debris.advance(1 / 60, 0.5);
    counts.push(findVisible(pieces).length);
    mostScraps = Math.max(mostScraps, findVisible(flying).length);
  }
  expect(counts[0]).toBe(6);
  expect(counts[60 * 2]).toBe(0);
  expect(mostScraps).toBeGreaterThan(30);
  expect(findVisible(flying)).toHaveLength(0);
});

test("the wind is only visible while it blows", () => {
  const pieces = new Pieces();
  const weather = new Weather(pieces);
  pieces.bake(new Baker(), new InkMaterials());
  weather.advance(0, 0.1, false);
  expect(findVisible(pieces)).toHaveLength(0);
  weather.advance(0.6, 0.1, false);
  const all = findVisible(pieces).length;
  expect(all).toBeGreaterThan(20);
  // Whoever wants it calm still has to know about the wind.
  weather.advance(0.6, 0.1, true);
  const calm = findVisible(pieces).length;
  expect(calm).toBeGreaterThan(20);
  expect(calm).toBeLessThan(all);
});
