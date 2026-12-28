import { type Bone, type Mesh, type SkinnedMesh, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Moment } from "../../src/client/minigames/moment.ts";
import type { FigureName } from "../../src/client/scene/figures/cast.ts";
import { figureDesigns } from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import {
  MinigameCamera,
  type ScreenPlace,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  buildRatRaceScenery,
  createGameShot,
  fieldOfView,
} from "../../src/client/scene/rat-race/rat-race-scenery.ts";
import {
  type Rubbish,
  type RubbishKind,
} from "../../src/shared/minigames/backyard.ts";
import {
  createRats,
  ratBody,
  ratRace,
  readRat,
  Yard,
} from "../../src/shared/minigames/rat-race.ts";
import { idle, type Pawn } from "../../src/shared/movement.ts";

vi.setConfig({ testTimeout: 30_000 });

/** The evening is painted on a canvas, and here is none. */
beforeEach(() => {
  const paper = new Proxy({}, { get: () => () => undefined, set: () => true });
  vi.stubGlobal("document", {
    createElement: () => ({ getContext: () => paper }),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
/** As fast as a rat gets that is far behind and has had cheese. */
const highestSpeed =
  ratRace.speed * (1 + ratRace.mostEnvy) * ratRace.boost.factor;

describe.each([4, 6])("while the own rat runs, with %i of them", (count) => {
  const yard = new Yard(1, count);
  const camera = new MinigameCamera(fieldOfView);
  camera.show(createGameShot(50, yard.laneCount));
  camera.advance(0, Infinity);

  function placeOf(x: number, y: number, z: number): ScreenPlace {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  }

  test("all lanes are in the picture and above the cards", () => {
    for (const lane of [0, yard.laneCount - 1]) {
      const z = yard.laneZ(lane);
      expect(placeOf(50, 0, z).y).toBeLessThan(cardsBegin);
      // The tallest rider with a name above, on top of a jump.
      expect(placeOf(50, 1.4 + 2.4, z).y).toBeGreaterThan(0);
      expect(placeOf(49, 0, z).x).toBeGreaterThan(0.1);
    }
  });

  test("everything can be seen more than a second before it matters", () => {
    for (const z of [yard.laneZ(0), 0, yard.laneZ(yard.laneCount - 1)]) {
      let visible = 0;
      while (placeOf(50 + visible, 0.3, z).x < 0.98) visible += 0.1;
      const way = visible - ratBody.nose;
      expect(way / ratRace.speed).toBeGreaterThan(1.1);
      expect(way / highestSpeed).toBeGreaterThan(0.65);
    }
  });
});

/** The box around everything that belongs to one of the pieces. */
interface Box {
  readonly low: Vector3;
  readonly high: Vector3;
}

/** Runs one rat along, and measures what is really drawn. */
function openScene(rubbish: Rubbish[]) {
  const yard = Object.assign(new Yard(1, 4), { rubbish, food: [] });
  const cast: FigureName[] = ["KOLBEN"];
  const scenery = buildRatRaceScenery(yard)({
    baker: new Baker(),
    materials: new InkMaterials(),
    camera: new MinigameCamera(fieldOfView),
    cast,
    own: 0,
  });
  const figure = new Figure(figureDesigns.KOLBEN);
  const [, pieces] = scenery.objects;
  const meshes = (pieces?.children[0]?.children ?? []) as (Mesh &
    SkinnedMesh)[];
  const bones = meshes[0]?.skeleton.bones ?? [];

  /** @param isWanted Chooses pieces by their joints. */
  function measure(isWanted: (bone: Bone) => boolean): Box {
    pieces?.updateMatrixWorld(true);
    const low = new Vector3(Infinity, Infinity, Infinity);
    const high = low.clone().negate();
    const point = new Vector3();
    const wanted = bones.map(isWanted);
    for (const mesh of meshes) {
      mesh.skeleton.update();
      const joints = mesh.geometry.getAttribute("skinIndex");
      for (let index = 0; index < joints.count; index++) {
        if (!wanted[joints.getX(index)]) continue;
        mesh.getVertexPosition(index, point);
        low.min(point);
        high.max(point);
      }
    }
    return { low, high };
  }
  const [body] = bones;
  const isRat = (bone: Bone): boolean =>
    bone === body ||
    (bone.parent !== null && bone.parent !== pieces
      ? isRat(bone.parent as Bone)
      : false);

  function show(pawn: Pawn, step: number) {
    const moment: Moment = {
      phase: "PLAYING",
      startsIn: 0,
      step,
      seenStep: step,
      pawns: [pawn],
      winners: [],
    };
    scenery.direct?.(figure, 0, moment);
    scenery.advance(moment, 1 / 30, false);
    scenery.direct?.(figure, 0, moment);
  }
  return {
    yard,
    show,
    riderY: () => figure.position.y,
    measureRat: () => measure(isRat),
    measureThing: ({ x, z }: Rubbish) =>
      measure(
        ({ position, scale, parent }) =>
          parent === pieces &&
          scale.x > 0 &&
          Math.abs(position.x - x) < 0.01 &&
          Math.abs(position.z - z) < 0.01,
      ),
  };
}

const sizes = {
  BIN: { halfWidth: 0.55, halfDepth: 0.72, height: 1.55 },
  SACK: { halfWidth: 0.4, halfDepth: 0.7, height: 0.5 },
  FENCE: { halfWidth: 0.12, halfDepth: 0.84, height: 0.5 },
} as const;
const put = (kind: RubbishKind, x: number): Rubbish => ({
  id: 0,
  kind,
  lane: 2,
  x,
  z: 0,
  ...sizes[kind],
});

function placeRat(x: number): Pawn {
  const [rat] = createRats(1, 1) as [Pawn];
  const { gauges, marks } = rat.ride ?? { gauges: [], marks: [] };
  const ride = { gauges, marks: marks.with(1, 2) };
  return { ...rat, x, z: 0, velocityX: ratRace.speed, ride };
}

describe("what is drawn", () => {
  test.each(["BIN", "SACK", "FENCE"] as const)(
    "a %s is as large as the rules say",
    (kind) => {
      const thing = put(kind, 10);
      const { show, measureThing } = openScene([thing]);
      show(placeRat(5), 1);
      const { low, high } = measureThing(thing);
      expect(high.y).toBeGreaterThan(thing.height - 0.06);
      expect(high.y).toBeLessThan(thing.height + 0.15);
      for (const [size, half] of [
        [high.x - low.x, thing.halfWidth],
        [high.z - low.z, thing.halfDepth],
      ] as const) {
        expect(size / (2 * half)).toBeGreaterThan(0.8);
        expect(size / (2 * half)).toBeLessThan(1.25);
      }
    },
  );

  test("a rat flies as high as its pawn, together with its rider", () => {
    const { show, measureRat, riderY } = openScene([]);
    show(placeRat(5), 1);
    const [ground, seat] = [measureRat(), riderY()];
    show({ ...placeRat(5), y: 1.2, velocityY: 0.01 }, 2);
    expect(measureRat().low.y - ground.low.y).toBeGreaterThan(1.05);
    expect(riderY() - seat).toBeCloseTo(1.2, 1);
  });

  test.each(["SACK", "FENCE"] as const)(
    "nobody goes through a %s who jumps over it",
    (kind) => {
      const thing = put(kind, 10);
      const { yard, show, measureRat, measureThing } = openScene([thing]);
      let pawn = placeRat(5);
      let isTold = false;
      for (let step = 1; step < 50; step++) {
        const gap = thing.x - thing.halfWidth - pawn.x - ratBody.chest;
        const jump: boolean = !isTold && gap < 1.3;
        isTold ||= jump;
        [pawn] = yard.move([pawn], [{ ...idle, jump }], step) as [Pawn];
        show(pawn, step);
        const [rat, box] = [measureRat(), measureThing(thing)];
        const isAbove = rat.high.x > box.low.x && rat.low.x + 1 < box.high.x;
        // Behind its feet, it only drags along a thin tail.
        if (isAbove) expect(rat.low.y).toBeGreaterThan(thing.height - 0.12);
      }
      expect(readRat(pawn).broken).toBe(-1);
      expect(pawn.x).toBeGreaterThan(12);
    },
  );

  test("the nose of a rat stops where a bin begins", () => {
    const thing = put("BIN", 10);
    const { yard, show, measureRat } = openScene([thing]);
    let pawn = placeRat(6);
    let deepest = -Infinity;
    for (let step = 1; readRat(pawn).broken < 0; step++) {
      [pawn] = yard.move([pawn], [idle], step) as [Pawn];
      show(pawn, step);
      deepest = Math.max(deepest, measureRat().high.x);
    }
    const front = thing.x - thing.halfWidth;
    expect(deepest).toBeGreaterThan(front - 0.15);
    expect(deepest).toBeLessThan(front + 0.2);
  });
});
