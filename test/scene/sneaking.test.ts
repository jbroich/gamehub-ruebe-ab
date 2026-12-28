import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { measureAnatomy } from "../../src/client/scene/figures/anatomy.ts";
import { figureDesigns } from "../../src/client/scene/figures/cast.ts";
import type { FigureDesign } from "../../src/client/scene/figures/design.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { jointNames } from "../../src/client/scene/figures/joints.ts";
import {
  bootBack,
  bootFront,
  bootHeight,
} from "../../src/client/scene/figures/limbs.ts";

const sides = ["left", "right"] as const;

/** Both ends of both soles, where they are in the scene. */
function createSoles(design: FigureDesign, figure: Figure) {
  const anatomy = measureAnatomy(design);
  return sides.flatMap((side) => {
    const { boot, leg } = anatomy[side];
    const name = `${side}Foot` as const;
    const inverse = figure.rig.skeleton.boneInverses[jointNames.indexOf(name)];
    if (!inverse) throw new Error("A joint is missing");
    return [bootFront, -bootBack].map((edge) => {
      const rest = new Vector3(0, -bootHeight, edge)
        .multiplyScalar(design.boot.size)
        .applyQuaternion(boot)
        .add(leg.end);
      return () =>
        rest
          .clone()
          .applyMatrix4(inverse)
          .applyMatrix4(figure.rig.jointOf(name).matrixWorld);
    });
  });
}

function placesOf(figure: Figure): Vector3[] {
  figure.object.updateMatrixWorld(true);
  return jointNames
    .filter((name) => name !== "burst")
    .map((name) => figure.placeOf(name, new Vector3()));
}

function largestDistance(
  one: readonly Vector3[],
  other: readonly Vector3[],
): number {
  return Math.max(
    ...one.map((place, index) => place.distanceTo(other[index] ?? place)),
  );
}

describe.each(Object.entries(figureDesigns))("%s", (_, design) => {
  const usualSpeed = design.temperament.sneak.speed;

  function startSneaking(): Figure {
    const figure = new Figure(design);
    figure.speed = usualSpeed;
    figure.perform("SNEAK");
    figure.advance(1, true);
    return figure;
  }

  test("sneaks without sliding, and one foot is always on the ground", () => {
    const figure = startSneaking();
    const soles = createSoles(design, figure);
    const before = soles.map(() => new Vector3(0, Infinity, 0));
    const slides = soles.map(() => 0);
    const seconds = 1 / 400;
    let framesInAir = 0;
    for (let frame = 0; frame < 400; frame++) {
      figure.advance(seconds, true);
      figure.position.z += usualSpeed * seconds;
      figure.object.updateMatrixWorld(true);
      let isOnGround = false;
      soles.forEach((findPlace, index) => {
        const place = findPlace();
        const last = before[index] ?? place;
        expect(place.y).toBeGreaterThan(-0.002);
        const isTouching = place.y < 0.001 && last.y < 0.001;
        if (isTouching) isOnGround = true;
        const slide = Math.hypot(place.x - last.x, place.z - last.z);
        slides[index] = isTouching ? (slides[index] ?? 0) + slide : 0;
        // From touching down to lifting off. Nobody sees a single centimeter.
        expect(slides[index]).toBeLessThan(0.0125);
        last.copy(place);
      });
      if (!isOnGround) framesInAir++;
    }
    expect(framesInAir).toBeLessThan(5);
  });

  test("freezes in the middle of a step when it stops", () => {
    const figure = startSneaking();
    figure.speed = 0;
    figure.advance(0.5, true);
    const frozen = placesOf(figure);
    figure.advance(1, true);
    expect(largestDistance(frozen, placesOf(figure))).toBeLessThan(0.001);
    const standing = new Figure(design);
    standing.advance(0, true);
    expect(largestDistance(frozen, placesOf(standing))).toBeGreaterThan(0.1);
  });
});
