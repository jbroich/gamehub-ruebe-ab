import { type Object3D, Vector3 } from "three";
import { addGroup, Thing } from "../ink/parts.ts";
import { Body } from "./body.ts";
import type { FigureDesign } from "./design.ts";
import {
  addArm,
  addBoot,
  addFist,
  addLeg,
  bendLimb,
  bootHeight,
  directionOn,
  type Side,
} from "./limbs.ts";
import type { Pose } from "./poses.ts";

/** Builds a figure that is frozen in one pose, with its feet at the origin. */
export function buildFigure(design: FigureDesign, pose: Pose): Thing {
  const root = new Thing();
  // The figure leans around its feet, so this has its own node.
  const figure = addGroup(root);
  const body = new Body(design.body);
  body.addTo(figure);
  const { face } = design;
  body.addFace(figure, face.paint(pose.mood), face, face.at);
  design.dress(figure, body);
  const soles = [
    addLimbs(figure, body, design, pose, -1),
    addLimbs(figure, body, design, pose, 1),
  ];
  figure.rotation.x = pose.lean;
  if (!pose.isAirborne) figure.position.y = -Math.min(...soles);
  return root;
}

/** Returns the height of the sole. */
function addLimbs(
  figure: Object3D,
  body: Body,
  design: FigureDesign,
  pose: Pose,
  side: Side,
): number {
  const [armPose, legPose] =
    side === -1 ? [pose.leftArm, pose.leftLeg] : [pose.rightArm, pose.rightLeg];

  const [shoulderDistance, shoulderHeight] = design.shoulder;
  const shoulder = body.centerAt(shoulderHeight);
  shoulder.x += side * shoulderDistance;
  const forearm = directionOn(side, armPose[1]);
  const arm = bendLimb(
    shoulder,
    [directionOn(side, armPose[0]), forearm],
    design.armLengths,
  );
  addArm(figure, arm, design.armRadii, design.armColor);
  design.dressArm?.(figure, arm, side);
  addFist(figure, arm.end, forearm, design.fist, pose.hasOpenHands);

  const [hipDistance, hipHeight] = design.hip;
  const shin = directionOn(side, legPose[1]);
  const leg = bendLimb(
    new Vector3(side * hipDistance, hipHeight, 0),
    [directionOn(side, legPose[0]), shin],
    design.legLengths,
  );
  const kneeColor = side === 1 ? design.bareKneeColor : undefined;
  const { legRadii, legColor, boot } = design;
  addLeg(figure, leg, legRadii, legColor, kneeColor ?? legColor);
  // While running, the feet point ahead.
  const toesOut = pose.lean ? 0.08 : 0.38;
  addBoot(figure, leg.end, shin, boot, side * toesOut);
  return leg.end.y - bootHeight * boot.size;
}
