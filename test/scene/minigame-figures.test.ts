import { Matrix4, MeshBasicMaterial, SkinnedMesh, Vector3 } from "three";
import { describe, expect, test } from "vitest";
import type { Action } from "../../src/client/scene/figures/animation.ts";
import { buildFigure } from "../../src/client/scene/figures/build-figure.ts";
import {
  figureDesigns,
  figureNames,
} from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { jointNumbers } from "../../src/client/scene/figures/joints.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { minigameScale } from "../../src/client/scene/minigame/sizes.ts";
import { shredder } from "../../src/shared/minigames/shredder.ts";
import { bodyRadius, walkSpeed } from "../../src/shared/movement.ts";

/** Arms and boots may reach over a crate, but not what belongs to the body. */
const bodyJoints: readonly number[] = [
  jointNumbers.hips,
  jointNumbers.chest,
  jointNumbers.coatLeft,
  jointNumbers.coatRight,
  jointNumbers.coatBack,
];
/** Nobody sees less than a hand in the ink of an outline. */
const tolerance = 0.12;

/** How far the body reaches to the side and how high the figure is. */
function measure(name: (typeof figureNames)[number], action: Action = "RUN") {
  const original = figureDesigns[name];
  const design = { ...original, size: original.size * minigameScale[name] };
  const figure = new Figure(design);
  const meshes = new Baker().bake(buildFigure(design)).map(({ geometry }) => {
    const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial());
    mesh.bind(figure.rig.skeleton, new Matrix4());
    figure.object.add(mesh);
    return mesh;
  });
  figure.speed = action === "RUN" ? walkSpeed : 0;
  figure.perform(action);
  // Standing up or getting down takes a moment.
  if (action !== "RUN") figure.advance(0.3, false);
  let width = 0;
  let height = 0;
  const point = new Vector3();
  for (let frame = 0; frame < 8; frame++) {
    figure.advance(0.04, false);
    figure.object.updateMatrixWorld(true);
    figure.rig.skeleton.update();
    for (const mesh of meshes) {
      const joints = mesh.geometry.getAttribute("skinIndex");
      const shares = mesh.geometry.getAttribute("skinWeight");
      // Every seventh point is enough to know how wide a body is.
      for (let index = 0; index < joints.count; index += 7) {
        mesh.getVertexPosition(index, point).applyMatrix4(mesh.matrixWorld);
        height = Math.max(height, point.y);
        const isBody =
          shares.getX(index) > 0 && bodyJoints.includes(joints.getX(index));
        const isBesideCrate = point.y < shredder.crate.height;
        if (isBody && isBesideCrate) width = Math.max(width, Math.abs(point.x));
      }
    }
  }
  return { width, height };
}

describe("in minigames", () => {
  const sizes = figureNames.map((name) => ({ name, ...measure(name) }));

  test.each(sizes)("$name is as wide as the rules say", ({ width }) => {
    expect(width).toBeLessThan(bodyRadius + tolerance);
  });

  test.each(figureNames)("%s gets out of the way when ducking", (name) => {
    const surfing = measure(name, "SURF").height;
    const ducking = measure(name, "DUCK").height;
    // A pipe in between hits everybody who stands and nobody who ducks.
    expect(surfing).toBeGreaterThan(1.45);
    expect(ducking).toBeLessThan(1.1);
  });

  test("the gang still looks like the gang", () => {
    // Everybody is a bit taller than two crates.
    for (const { height } of sizes) {
      expect(height).toBeGreaterThan(1.5);
      expect(height).toBeLessThan(2.4);
    }
    const scales = Object.values(minigameScale);
    expect(Math.max(...scales) / Math.min(...scales)).toBeLessThan(1.15);
  });
});
