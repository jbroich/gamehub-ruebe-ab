import type { Side } from "./limbs.ts";

type Named<Joint extends string> = `left${Joint}` | `right${Joint}`;

/** A hand shows either its fist or its open fingers, the other one is hidden. */
const jointsOfSide = [
  "UpperArm",
  "Forearm",
  "Hand",
  "Fist",
  "OpenHand",
  "Thigh",
  "TrouserLeg",
  "Shin",
  "Foot",
] as const;
export type JointOfSide = (typeof jointsOfSide)[number];

const trunkJoints = [
  "hips",
  "chest",
  "crown",
  "crownTip",
  "coatLeft",
  "coatRight",
  "coatBack",
  "collar",
  "pendulum",
  "burst",
] as const;

export type JointName = (typeof trunkJoints)[number] | Named<JointOfSide>;

export function jointOn(side: Side, joint: JointOfSide): JointName {
  return side === -1 ? `left${joint}` : `right${joint}`;
}

/** The order in which the graphics card gets them. */
export const jointNames: readonly JointName[] = [
  ...trunkJoints,
  ...jointsOfSide.map((joint) => jointOn(-1, joint)),
  ...jointsOfSide.map((joint) => jointOn(1, joint)),
];

export const jointNumbers = Object.fromEntries(
  jointNames.map((name, index) => [name, index]),
) as Record<JointName, number>;
