import { Box3, Group } from "three";
import { describe, expect, test } from "vitest";
import { buildFigure } from "../../src/client/scene/figures/build-figure.ts";
import {
  Figure,
  figureDesigns,
} from "../../src/client/scene/figures/figure.ts";
import {
  flail,
  leap,
  mirror,
  run,
  standIn,
} from "../../src/client/scene/figures/poses.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";

describe.each(Object.entries(figureDesigns))("%s", (_, design) => {
  function boundsIn(pose: Parameters<typeof buildFigure>[1]): Box3 {
    const bounds = new Box3();
    for (const { geometry } of new Baker().bake(buildFigure(design, pose))) {
      geometry.computeBoundingBox();
      if (geometry.boundingBox) bounds.union(geometry.boundingBox);
    }
    return bounds;
  }

  test("stands with both feet on the ground", () => {
    const { min, max } = boundsIn(standIn(design.stance));
    // Only the height of the ankle counts, a tilted boot sinks in a little.
    expect(Math.abs(min.y)).toBeLessThan(0.08);
    expect(max.y).toBeGreaterThan(2);
  });

  test("can take every pose", () => {
    for (const pose of [run, mirror(run), leap, flail]) {
      expect(boundsIn(pose).isEmpty()).toBe(false);
    }
  });
});

function createFigure() {
  const postures = { STANDING: new Group(), LEAPING: new Group() };
  return { postures, figure: new Figure(0.9, postures) };
}

test("a figure breathes, unless everything is calm", () => {
  const { figure } = createFigure();
  figure.advance(0, false);
  expect(figure.advance(0.1, false)).toBe(true);
  figure.advance(0.1, true);
  expect(figure.advance(0.1, true)).toBe(false);
});

test("a calm figure still shows where it goes and what it does", () => {
  const { figure, postures } = createFigure();
  figure.advance(0, true);
  figure.position.x = 3;
  expect(figure.advance(0, true)).toBe(true);
  figure.heading = 1;
  expect(figure.advance(0, true)).toBe(true);
  figure.posture = "LEAPING";
  expect(figure.advance(0, true)).toBe(true);
  expect(postures.LEAPING.visible).toBe(true);
  expect(postures.STANDING.visible).toBe(false);
});
