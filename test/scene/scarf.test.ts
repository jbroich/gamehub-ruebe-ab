import { Bone, Matrix4, type SkinnedMesh, Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { teamLooks } from "../../src/client/minigames/team-looks.ts";
import type { Action } from "../../src/client/scene/figures/animation.ts";
import {
  figureDesigns,
  type FigureName,
  figureNames,
} from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { placeOn } from "../../src/client/scene/figures/wear.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import { Pieces } from "../../src/client/scene/minigame/pieces.ts";
import {
  girthAt,
  scarfFits,
} from "../../src/client/scene/minigame/scarf-fit.ts";
import { Scarf } from "../../src/client/scene/minigame/scarf.ts";
import { walkSpeed } from "../../src/shared/movement.ts";

const look = teamLooks[0];

function dress(name: FigureName) {
  const pieces = new Pieces();
  const scarf = new Scarf(pieces, name, look);
  pieces.bake(new Baker(), new InkMaterials());
  const meshes = pieces.object.children[0]?.children as SkinnedMesh[];
  const figure = new Figure(figureDesigns[name]);
  let beat = 0;
  /** @param move Where the figure goes, in meters per second. */
  const pass = (seconds: number, move = new Vector3()) => {
    for (let frame = 0; frame < seconds * 60; frame++) {
      beat += 1 / 60;
      figure.position.addScaledVector(move, 1 / 60);
      figure.advance(1 / 60, false);
      scarf.wear(figure, beat);
    }
  };
  /** All points of the cloth where they are in the design of the body. */
  const measure = () => {
    pieces.object.updateMatrixWorld(true);
    const undone = placeOn(figure, "chest", new Matrix4()).invert();
    const points: { point: Vector3; end: number }[] = [];
    for (const mesh of meshes) {
      mesh.skeleton.update();
      const joints = mesh.geometry.getAttribute("skinIndex");
      for (let index = 0; index < joints.count; index++) {
        const point = mesh.getVertexPosition(index, new Vector3());
        const joint = joints.getX(index);
        const end = joint === 0 ? -1 : Math.floor((joint - 1) / 4);
        points.push({ point: point.applyMatrix4(undone), end });
      }
    }
    return points;
  };
  /** The tip of the long end behind, in the scene. */
  const tipOf = () => {
    const joint = meshes[0]?.skeleton.bones.at(-1) ?? new Bone();
    joint.updateWorldMatrix(true, false);
    return joint.localToWorld(new Vector3(0, -scarfFits[name].lengths[1], 0));
  };
  return { figure, pass, measure, tipOf, meshes };
}

function heightsOf(points: readonly { point: Vector3 }[]) {
  const heights = points.map(({ point }) => point.y);
  return { low: Math.min(...heights), high: Math.max(...heights) };
}

describe.each(figureNames)("the scarf of %s", (name) => {
  test("has two ends of different length that hang down", () => {
    const { pass, measure } = dress(name);
    pass(0.5);
    const points = measure();
    const wrap = heightsOf(points.filter(({ end }) => end === -1));
    const front = heightsOf(points.filter(({ end }) => end === 0));
    const back = heightsOf(points.filter(({ end }) => end === 1));
    expect(front.low).toBeLessThan(wrap.low - 0.12);
    expect(back.low).toBeLessThan(front.low - 0.08);
  });

  test("goes around at a slant, and no two places of it are the same", () => {
    const { pass, measure } = dress(name);
    pass(0.5);
    const wrap = measure().filter(({ end }) => end === -1);
    const slices = Array.from({ length: 8 }, (_, slice) => {
      const isInSlice = ({ point: { x, z } }: (typeof wrap)[number]) =>
        Math.floor(((Math.atan2(x, z) + Math.PI) / (Math.PI * 2)) * 8) % 8 ===
        slice;
      return heightsOf(wrap.filter(isInSlice)).low;
    });
    expect(Math.max(...slices) - Math.min(...slices)).toBeGreaterThan(0.09);
  });

  test("leaves the face alone", () => {
    const { pass, measure } = dress(name);
    pass(0.5);
    const { at, height } = figureDesigns[name].face;
    const inFront = measure().filter(
      ({ point: { x, z } }) => z > 0 && Math.abs(x) < 0.2,
    );
    const { low, high } = heightsOf(inFront);
    // Painted faces have an empty edge, and a chin may be warm.
    const isBelow = high < at - height * 0.22;
    const isAbove = low > at + height * 0.22;
    expect(isBelow || isAbove).toBe(true);
  });

  const actions: readonly [Action, number][] = [
    ["STAND", 0],
    ["RUN", walkSpeed],
    ["JUMP", 3],
    ["STAGGER", 6],
    ["FALL", 0],
  ];
  test.each(actions)("never cuts through the body: %s", (action, speed) => {
    const { figure, pass, measure } = dress(name);
    pass(0.2);
    figure.speed = speed;
    figure.course = action === "STAGGER" ? Math.PI : 0;
    figure.perform(action);
    const { bendAt, depth } = figureDesigns[name].body;
    for (let moment = 0; moment < 6; moment++) {
      pass(0.09, new Vector3(0, action === "FALL" ? -8 : 0, 0));
      for (const { point, end } of measure()) {
        if (end < 0) continue;
        const [x, z] = bendAt(point.y);
        const distance = Math.hypot(point.x - x, (point.z - z) / depth);
        expect(distance).toBeGreaterThan(girthAt(name, point.y) - 0.09);
      }
    }
  });

  test("flies behind whoever runs, and above whoever falls", () => {
    const { figure, pass, tipOf } = dress(name);
    pass(0.5);
    const hanging = tipOf().sub(figure.position);
    figure.perform("RUN");
    figure.speed = walkSpeed;
    pass(0.8, new Vector3(0, 0, walkSpeed));
    const flying = tipOf().sub(figure.position);
    expect(flying.z).toBeLessThan(hanging.z - 0.15);
    expect(flying.y).toBeGreaterThan(hanging.y + 0.1);
    figure.speed = 0;
    figure.perform("FALL");
    pass(0.6, new Vector3(0, -9, 0));
    const falling = tipOf().sub(figure.position);
    expect(falling.y).toBeGreaterThan(hanging.y + 0.4);
  });
});

test("nobody sees a scarf without a figure", () => {
  const { figure, pass, meshes } = dress("LOCKE");
  pass(0.1);
  figure.object.visible = false;
  pass(0.1);
  for (const { scale } of meshes[0]?.skeleton.bones ?? []) {
    expect(scale.x).toBe(0);
  }
  figure.object.visible = true;
  pass(0.1);
  for (const { matrix } of meshes[0]?.skeleton.bones ?? []) {
    expect(matrix.determinant()).toBeGreaterThan(0.1);
  }
});
