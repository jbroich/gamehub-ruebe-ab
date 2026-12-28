import { expect, test } from "vitest";
import {
  type FigureName,
  figureDesigns,
  figureNames,
} from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import { Blows } from "../../src/client/scene/minigame/blows.ts";
import {
  bodyRadius,
  createPawn,
  idle,
  movePawns,
  type Pawn,
} from "../../src/shared/movement.ts";
import { armLength } from "../../src/client/scene/minigame/sizes.ts";

const frame = 1 / 30;

/** One shoves to the right in the first step, the other one just stands there. */
function play(cast: readonly FigureName[], distance: number) {
  const workshop = { baker: new Baker(), materials: new InkMaterials() };
  const blows = new Blows(workshop, cast);
  const [name = "KNARZ"] = cast;
  const figure = new Figure(figureDesigns[name]);
  let pawns: Pawn[] = [
    { ...createPawn(0, 0), facingX: 1, facingZ: 0 },
    createPawn(distance, 0),
  ];
  blows.follow(pawns, frame);
  const visible = () =>
    blows.object.children
      .filter((child) => "isBone" in child && child.scale.x > 0)
      .map(({ position }) => position);
  return Array.from({ length: 20 }, (_, step) => {
    const inputs = [{ ...idle, shove: step === 0 }, idle];
    pawns = movePawns(pawns, inputs, {
      halfWidth: 20,
      halfDepth: 20,
      edge: "WALL",
    });
    blows.follow(pawns, frame);
    const { x = 0, y = 0, z = 0 } = pawns[0] ?? {};
    figure.position.set(x, y, z);
    blows.lean(0, figure);
    return {
      ahead: figure.position.x - x,
      strokes: visible().map((position) => position.clone()),
      victimX: pawns[1]?.x ?? 0,
    };
  });
}

test.each(figureNames)("%s touches whoever flies away", (name) => {
  for (const distance of [1.1, 1.5, 1.85]) {
    const steps = play([name, "BARON"], distance);
    const hands = Math.max(
      ...steps.map(({ ahead }) => ahead + armLength[name]),
    );
    // Into the picture of the other one a bit, but never through them.
    expect(hands).toBeGreaterThan(distance - bodyRadius);
    expect(hands).toBeLessThan(distance + bodyRadius);
    // Before the other one is gone, and everybody is back in time.
    const touches = steps.findIndex(
      ({ ahead }) => ahead + armLength[name] > distance - bodyRadius,
    );
    const leaves = steps.findIndex(({ victimX }) => victimX > distance);
    expect(touches).toBeLessThanOrEqual(leaves);
    expect(steps.at(-1)?.ahead).toBe(0);
  }
});

test("a stroke shows how far somebody reached who has hit nobody", () => {
  const steps = play(["KNARZ", "BARON"], 4);
  expect(steps[0]?.strokes).toMatchObject([{ x: 0, z: 0 }]);
  expect(steps.at(-1)?.strokes).toEqual([]);
  expect(play(["KNARZ", "BARON"], 1.6).flatMap((step) => step.strokes)).toEqual(
    [],
  );
});
