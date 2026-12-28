import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { figureDesigns } from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { findHeldPlace } from "../../src/client/scene/minigame/carrying.ts";

const pace = 60;

describe.each(Object.entries(figureDesigns))("%s", (_, design) => {
  /** How far a foot gets, and where the thing in both hands is meanwhile. */
  function carry(speed: number) {
    const figure = new Figure(design);
    figure.speed = speed;
    figure.perform("CARRY");
    const feet: Vector3[] = [];
    const held: Vector3[] = [];
    for (let frame = 0; frame < 2 * pace; frame++) {
      figure.advance(1 / pace, false);
      figure.object.updateMatrixWorld(true);
      // The arms need a moment to get there.
      if (frame < pace / 2) continue;
      feet.push(figure.placeOf("leftFoot", new Vector3()));
      held.push(findHeldPlace(figure, new Vector3()));
    }
    const depths = feet.map(({ z }) => z);
    return { stride: Math.max(...depths) - Math.min(...depths), held };
  }

  test("walks on with full hands", () => {
    expect(carry(0).stride).toBeLessThan(0.1);
    expect(carry(4).stride).toBeGreaterThan(0.3);
  });

  test("holds things in front of the belly, not inside of it", () => {
    for (const { held } of [carry(0), carry(4)]) {
      for (const { x, y, z } of held) {
        expect(Math.abs(x)).toBeLessThan(0.4 * design.size);
        expect(y).toBeGreaterThan(0.4 * design.size);
        expect(z).toBeGreaterThan(0.3 * design.size);
      }
    }
  });
});
