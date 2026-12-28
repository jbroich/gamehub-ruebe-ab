import { Vector3 } from "three";
import { expect, test } from "vitest";
import { characterNameOf } from "../../src/client/characters.ts";
import { figureDesigns } from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { stepsPerMeter } from "../../src/client/sound/minigame-sounds.ts";
import { gang } from "../../src/shared/gang.ts";
import { walkSpeed } from "../../src/shared/movement.ts";

const frameSeconds = 1 / 60;
const seconds = 3;

test.each(gang.map((_, character) => characterNameOf(character)))(
  "a step of %s is heard in the moment in which a foot comes down",
  (name) => {
    const figure = new Figure(figureDesigns[name]);
    const feet = ["leftFoot", "rightFoot"] as const;
    const place = new Vector3();
    const lookAtFeet = () => {
      figure.object.updateMatrixWorld(true);
      return feet.map((foot) => {
        const { y, z } = figure.placeOf(foot, place);
        return { height: y, ahead: z };
      });
    };
    const ankleHeight = lookAtFeet()[0]?.height ?? 0;
    let stepCount = 0;
    let hasStepped = false;
    figure.onStep = () => {
      hasStepped = true;
      stepCount++;
    };
    figure.speed = walkSpeed;
    figure.perform("RUN");
    /** How high each foot was since its last step. */
    const highest = [0, 0];
    const order: number[] = [];
    for (let time = 0; time < seconds; time += frameSeconds) {
      hasStepped = false;
      figure.advance(frameSeconds, false);
      const [left, right] = lookAtFeet();
      if (!left || !right) throw new Error("There should be two feet");
      for (const [foot, { height }] of [left, right].entries()) {
        highest[foot] = Math.max(highest[foot] ?? 0, height);
      }
      // At first, the figure still changes from standing to running.
      if (!hasStepped || time < 0.3) continue;
      // Whoever runs puts down the foot that is in front.
      const landed = left.ahead > right.ahead ? 0 : 1;
      const { height } = landed === 0 ? left : right;
      expect(height).toBeLessThan(ankleHeight + 0.1);
      expect(highest[landed]).toBeGreaterThan(height + 0.1);
      highest[landed] = 0;
      order.push(landed);
    }
    expect(order.length).toBeGreaterThan(5);
    for (const [index, foot] of order.entries()) {
      if (index > 0) expect(foot).toBe(1 - (order[index - 1] ?? 0));
    }
    // The flat picture has no feet, but it should not sound any different.
    const perMeter = stepCount / (seconds * walkSpeed);
    expect(perMeter / stepsPerMeter[name]).toBeGreaterThan(0.9);
    expect(perMeter / stepsPerMeter[name]).toBeLessThan(1.1);
  },
);

test("nobody can be heard walking who does something else", () => {
  const figure = new Figure(figureDesigns.LOCKE);
  let count = 0;
  figure.onStep = () => count++;
  figure.speed = walkSpeed;
  for (const action of ["JUMP", "STAGGER", "FALL"] as const) {
    figure.perform(action);
    for (let frame = 0; frame < 60; frame++) figure.advance(1 / 60, false);
  }
  expect(count).toBe(0);
});
