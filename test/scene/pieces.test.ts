import { type SkinnedMesh, Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import { cel } from "../../src/client/scene/ink/paint.ts";
import { addPart } from "../../src/client/scene/ink/parts.ts";
import { hidePiece, Pieces } from "../../src/client/scene/minigame/pieces.ts";
import { Load } from "../../src/client/scene/shredder/load.ts";
import { Splinters } from "../../src/client/scene/shredder/splinters.ts";
import { Warnings } from "../../src/client/scene/shredder/warnings.ts";
import { createBlock } from "../../src/client/scene/shapes/geometries.ts";
import {
  Belt,
  findHalfWidth,
  shredder,
} from "../../src/shared/minigames/shredder.ts";

function bakePieces(pieces: Pieces): SkinnedMesh[] {
  pieces.bake(new Baker(), new InkMaterials());
  pieces.object.updateMatrixWorld(true);
  return pieces.object.children[0]?.children as SkinnedMesh[];
}

/** The box around all points of everything that is visible. */
function measure(meshes: readonly SkinnedMesh[]) {
  const point = new Vector3();
  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = low.clone().negate();
  for (const mesh of meshes) {
    mesh.skeleton.update();
    const { count } = mesh.geometry.getAttribute("position");
    for (let index = 0; index < count; index++) {
      const joint = mesh.geometry.getAttribute("skinIndex").getX(index);
      if (mesh.skeleton.bones[joint]?.scale.x === 0) continue;
      mesh.getVertexPosition(index, point);
      low.min(point);
      high.max(point);
    }
  }
  return { low, high };
}

describe("pieces", () => {
  test("share one draw call, and each follows its own joint", () => {
    const pieces = new Pieces();
    const cube = createBlock(1, 1, 1);
    const [near, far, gone] = [0, 1, 2].map(() =>
      pieces.add((piece) => addPart(piece, cube, cel("#ff0000"))),
    );
    near?.position.set(0, 0, 0);
    far?.position.set(10, 0, 0);
    gone?.position.set(500, 0, 0);
    if (gone) hidePiece(gone);
    const meshes = bakePieces(pieces);
    expect(meshes).toHaveLength(1);
    const { low, high } = measure(meshes);
    expect(low.x).toBeCloseTo(-0.5);
    expect(high.x).toBeCloseTo(10.5);
  });

  test("never are more than their numbers can tell apart", () => {
    const pieces = new Pieces();
    const fill = () => {
      for (let count = 0; count <= 256; count++) pieces.add(() => {});
    };
    expect(fill).toThrow("too many");
  });
});

describe("crates and barrels", () => {
  test.each(["CRATE", "BARREL"] as const)(
    "a %s is exactly as large as the rules say",
    (kind) => {
      const pieces = new Pieces();
      const load = new Load(pieces, 3);
      const size = kind === "CRATE" ? shredder.crate : shredder.barrel;
      load.show([{ id: 1, kind, x: 0.75, z: 2, ...size }], 0);
      const { low, high } = measure(bakePieces(pieces));
      expect(low.x).toBeCloseTo(0.75 - size.halfWidth, 1);
      expect(high.x).toBeCloseTo(0.75 + size.halfWidth, 1);
      expect(low.y).toBeCloseTo(0, 1);
      expect(high.y).toBeCloseTo(size.height, 1);
      expect(low.z).toBeCloseTo(2 - size.halfDepth, 1);
      expect(high.z).toBeCloseTo(2 + size.halfDepth, 1);
    },
  );

  test.each([4, 5, 6])("are enough for %i figures", (figureCount) => {
    const lanes = (2 * findHalfWidth(figureCount)) / shredder.laneWidth;
    for (let seed = 0; seed < 40; seed++) {
      const belt = new Belt(seed, figureCount);
      for (let step = 0; step < 1800; step += 15) {
        const kinds = belt.itemsAt(step).map(({ kind }) => kind);
        for (const kind of ["CRATE", "BARREL"]) {
          const count = kinds.filter((other) => other === kind).length;
          expect(count).toBeLessThanOrEqual(4 * (lanes - 1));
        }
      }
    }
  });
});

test("every crate gets a sign before it comes, and no sign stays", () => {
  const pieces = new Pieces();
  const warnings = new Warnings(pieces);
  const meshes = bakePieces(pieces);
  const visibleSigns = () => {
    const joints = new Set(meshes.flatMap(({ skeleton }) => skeleton.bones));
    return [...joints].filter(({ scale }) => scale.x > 0);
  };
  const belt = new Belt(3, 6);
  const announced = new Set<number>();
  for (let step = 0; step < 900; step++) {
    warnings.show(belt, step, false);
    const signs = visibleSigns();
    for (const item of belt.itemsAt(step)) {
      if (item.z - item.halfDepth < 7.9) {
        // It has been announced by now, or was there from the beginning.
        expect(announced.has(item.id) || step < 40).toBe(true);
      } else if (signs.some(({ position }) => position.x === item.x)) {
        announced.add(item.id);
      }
    }
  }
  expect(announced.size).toBeGreaterThan(10);
  belt.stopsAt = 900;
  warnings.show(belt, 960, false);
  const coming = belt.itemsAt(960).filter(({ z }) => z > 7.9);
  expect(visibleSigns().length).toBeLessThanOrEqual(coming.length);
});

test("splinters fly, fall and disappear, the same way every time", () => {
  const fly = () => {
    const pieces = new Pieces();
    const splinters = new Splinters(pieces, ["KNARZ"]);
    const [mesh] = bakePieces(pieces);
    const joints = mesh?.skeleton.bones ?? [];
    const visible = () => joints.filter(({ scale }) => scale.x > 0);
    expect(visible()).toHaveLength(0);
    splinters.burstAll("KNARZ", { x: 1, y: 1, z: -6 });
    splinters.advance(0.2);
    const places = visible().map(({ position }) => position.toArray());
    // Towards the camera, not into the machine.
    for (const [, , z] of places) expect(z).toBeGreaterThan(-6);
    for (let frame = 0; frame < 150; frame++) splinters.advance(1 / 60);
    expect(visible()).toHaveLength(0);
    return places;
  };
  const first = fly();
  expect(first.length).toBeGreaterThan(20);
  expect(fly()).toEqual(first);
});
