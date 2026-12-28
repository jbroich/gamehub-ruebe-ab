import type { Matrix4 } from "three";
import type { Position } from "../ink/parts.ts";
import { figureDesigns, type FigureName } from "./cast.ts";
import type { Figure } from "./figure.ts";
import { type JointName, jointNumbers } from "./joints.ts";

// For whatever minigames put onto the gang. It is built in the coordinates in
// which the figures were designed, so nobody has to care how they move.

/** Around the neck, or what comes closest to one. */
const necks: Readonly<Record<FigureName, { height: number; radius: number }>> =
  {
    KNARZ: { height: 0.72, radius: 0.76 },
    ZUNDER: { height: 1.62, radius: 0.37 },
    BARON: { height: 1.74, radius: 0.53 },
    SPLITTER: { height: 1.98, radius: 0.31 },
    LOCKE: { height: 1.2, radius: 0.47 },
    KOLBEN: { height: 1.62, radius: 0.54 },
  };

export interface Neck {
  readonly at: Position;
  readonly radius: number;
  /** Compared to its width, with a bit of air around it. */
  readonly depth: number;
}

export function neckOf(name: FigureName): Neck {
  const { height, radius } = necks[name];
  const { bendAt, depth } = figureDesigns[name].body;
  const [x, z] = bendAt(height);
  return { at: [x, height, z], radius, depth: depth + 0.06 };
}

/**
 * Writes the matrix into `target` that turns coordinates of the design into
 * those of the scene, for something that moves along with a joint.
 */
export function placeOn(
  figure: Figure,
  joint: JointName,
  target: Matrix4,
): Matrix4 {
  const bone = figure.rig.jointOf(joint);
  bone.updateWorldMatrix(true, false);
  const rest = figure.rig.skeleton.boneInverses[jointNumbers[joint]];
  target.copy(bone.matrixWorld);
  return rest ? target.multiply(rest) : target;
}
