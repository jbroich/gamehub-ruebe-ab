import { Vector3 } from "three";
import { measureAnatomy } from "../../src/client/scene/figures/anatomy.ts";
import {
  figureDesigns,
  type FigureName,
} from "../../src/client/scene/figures/cast.ts";
import type { Figure } from "../../src/client/scene/figures/figure.ts";
import { jointNames } from "../../src/client/scene/figures/joints.ts";
import {
  bootBack,
  bootFront,
  bootHeight,
} from "../../src/client/scene/figures/limbs.ts";

const sides = ["left", "right"] as const;
/** Toes, middle and heel. The outermost edge may reach over a plank. */
const places = [0.8 * bootFront, 0, -0.8 * bootBack];

/** Ways to find out where the soles of a figure are in the scene. */
export function createSoles(
  name: FigureName,
  { rig }: Figure,
): (() => Vector3)[] {
  const design = figureDesigns[name];
  const anatomy = measureAnatomy(design);
  return sides.flatMap((side) => {
    const { boot, leg } = anatomy[side];
    const joint = `${side}Foot` as const;
    const inverse = rig.skeleton.boneInverses[jointNames.indexOf(joint)];
    if (!inverse) throw new Error("A joint is missing");
    return places.map((place) => {
      const rest = new Vector3(0, -bootHeight, place)
        .multiplyScalar(design.boot.size)
        .applyQuaternion(boot)
        .add(leg.end)
        .applyMatrix4(inverse);
      return () => rest.clone().applyMatrix4(rig.jointOf(joint).matrixWorld);
    });
  });
}
