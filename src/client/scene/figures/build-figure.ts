import { MathUtils, type Vector3 } from "three";
import { type Grip, Jointed } from "../ink/joints.ts";
import { Thing } from "../ink/parts.ts";
import { type Anatomy, measureAnatomy, type SideAnatomy } from "./anatomy.ts";
import { Body } from "./body.ts";
import type { FigureDesign, Hooks } from "./design.ts";
import {
  addBoot,
  addFingers,
  addForearm,
  addHand,
  addPalm,
  addShin,
  addThigh,
  addUpperArm,
} from "./limbs.ts";
import {
  type JointName,
  jointNumbers,
  type JointOfSide,
  jointOn,
} from "./joints.ts";

const { smoothstep, clamp } = MathUtils;

/**
 * Builds a figure as it stands. Every part belongs to the joints that move it,
 * and the coordinates are those of the design, before anything is lifted onto
 * the ground.
 */
export function buildFigure(
  design: FigureDesign,
  anatomy: Anatomy = measureAnatomy(design),
): Thing {
  const figure = new Thing();
  const addJointed = (grip: Grip): Jointed => {
    const jointed = new Jointed(grip);
    figure.add(jointed);
    return jointed;
  };
  const hooks: Hooks = {
    trunk: addJointed(gripTrunk(design)),
    crown: addJointed(gripCrown(design)),
    trousers: addJointed(gripTrousers(design)),
    coat: addJointed(gripCoat(design)),
  };

  const { face } = design;
  const body = new Body(design.body);
  body.addTo(hooks.trunk);
  body.addFace(hooks.trunk, face.paint("CALM"), face, face.at);
  design.dress(hooks, body);
  for (const side of [anatomy.left, anatomy.right]) {
    addLimbs(design, side, (joint) =>
      addJointed(gripFirmly(jointOn(side.side, joint))),
    );
  }
  return figure;
}

function addLimbs(
  design: FigureDesign,
  { side, arm, hand, leg, boot }: SideAnatomy,
  addTo: (joint: JointOfSide) => Jointed,
): void {
  const { armRadii, armColor, fist, legRadii, legColor } = design;
  addUpperArm(addTo("UpperArm"), arm, armRadii, armColor);
  const forearm = addTo("Forearm");
  addForearm(forearm, arm, armRadii, armColor);
  design.dressArm?.(forearm, arm, side);
  addPalm(addHand(addTo("Hand"), arm, hand, fist.size), fist);
  addFingers(addHand(addTo("Fist"), arm, hand, fist.size), fist, false);
  addFingers(addHand(addTo("OpenHand"), arm, hand, fist.size), fist, true);

  addThigh(addTo("Thigh"), leg, legRadii, legColor);
  const kneeColor = side === 1 ? design.bareKneeColor : undefined;
  addShin(addTo("Shin"), leg, legRadii, legColor, kneeColor ?? legColor);
  addBoot(addTo("Foot"), leg, boot, design.boot);
}

function gripFirmly(joint: JointName): Grip {
  const pulls = [[jointNumbers[joint], 1]] as const;
  return () => pulls;
}

const { hips, chest, crown, crownTip } = jointNumbers;

/** Everything on the trunk bends with it, or the clothes would get holes. */
function gripTrunk({ waist }: FigureDesign): Grip {
  return ({ y }) => {
    const share = smoothstep(y, waist.from, waist.to);
    return [
      [hips, 1 - share],
      [chest, share],
    ];
  };
}

/** Firm where it grows out of the head, loose at its tips. */
function gripCrown({ crown: { at, length } }: FigureDesign): Grip {
  return ({ x, y, z }) => {
    const distance = Math.hypot(x - at[0], y - at[1], z - at[2]) / length;
    const loose = smoothstep(distance, 0, 0.4);
    const looser = smoothstep(distance, 0.35, 1);
    return [
      [chest, 1 - loose],
      [crown, loose * (1 - looser)],
      [crownTip, loose * looser],
    ];
  };
}

/**
 * The legs of the trousers follow the thighs, so that those stay inside. The
 * seat of the trousers rather stays with the hips, or it would cave in as soon
 * as a knee comes up.
 */
function gripTrousers({ trousers }: FigureDesign): Grip {
  return ({ x, y, z }) => {
    if (!trousers) return [[hips, 1]];
    const seat = 0.4 * smoothstep(-z, 0, 0.2);
    const pull = smoothstep(-y, -trousers.from, -trousers.to) * (1 - seat);
    const right = smoothstep(x, -trousers.gap, trousers.gap);
    return [
      [hips, 1 - pull],
      [jointNumbers.leftTrouserLeg, pull * (1 - right)],
      [jointNumbers.rightTrouserLeg, pull * right],
    ];
  };
}

/** Above its hinge, a coat bends with the trunk. Below, three flaps swing. */
function gripCoat(design: FigureDesign): Grip {
  const { coat } = design;
  const gripUpperPart = gripTrunk(design);
  if (!coat) return gripUpperPart;
  if (coat.hinge > design.waist.from) {
    throw new Error("The flaps of a coat have to hang from below the waist");
  }
  return (point: Vector3) => {
    if (point.y >= coat.hinge) return gripUpperPart(point);
    const loose = smoothstep(-point.y, -coat.hinge, -coat.hem);
    // From 0 in front to 1 behind the back
    const around = Math.abs(Math.atan2(point.x, point.z)) / Math.PI;
    const back = loose * smoothstep(around, 0.55, 0.95);
    // Behind the back, no side may win before the other one does.
    const right = clamp(0.5 + point.x / 0.3, 0, 1);
    const flaps = loose - back;
    return [
      [hips, 1 - loose],
      [jointNumbers.coatLeft, flaps * (1 - right)],
      [jointNumbers.coatRight, flaps * right],
      [jointNumbers.coatBack, back],
    ];
  };
}
