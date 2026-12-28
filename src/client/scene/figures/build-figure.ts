import { MathUtils, type Vector3 } from "three";
import { type Grip, Jointed } from "../ink/joints.ts";
import { Part, Thing } from "../ink/parts.ts";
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

/** Figures are small, strokes as strong as those of a crate would cover them. */
const usualStrokes = 0.5;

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
    collar: addJointed(gripCollar(design)),
    pendulum: addJointed(gripPendulum(design)),
    burst: addJointed(gripFirmly("burst")),
  };

  const { face } = design;
  const body = new Body(design.body);
  const skin = body.addTo(hooks.trunk);
  body.addFace(hooks.trunk, face.paint("CALM"), face, face.at);
  design.dress(hooks, body);
  for (const side of [anatomy.left, anatomy.right]) {
    addLimbs(design, side, (joint) =>
      addJointed(gripFirmly(jointOn(side.side, joint))),
    );
  }
  figure.traverse((part) => {
    if (part instanceof Part) part.strokes = usualStrokes;
  });
  // The face is on it, and nobody recognizes a face behind strokes.
  skin.strokes = 0;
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
  for (const isOpen of fist.isAlwaysClosed ? [false] : [false, true]) {
    const joint = addTo(isOpen ? "OpenHand" : "Fist");
    const fingers = addHand(joint, arm, hand, fist.size);
    addFingers(fingers, fist, isOpen);
    design.dressHand?.(fingers, side, isOpen);
  }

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

/** Firm around the neck, loose at the tips of the leaves. */
function gripCollar(design: FigureDesign): Grip {
  const { collar, body } = design;
  const gripBody = gripTrunk(design);
  if (!collar) return gripBody;
  return (point) => {
    const across = point.x - collar.at[0];
    const forward = (point.z - collar.at[2]) / body.depth;
    const distance = Math.hypot(across, forward) - collar.radius;
    const loose = smoothstep(distance, 0, collar.length);
    return [
      ...gripBody(point).map(
        ([joint, share]) => [joint, share * (1 - loose)] as const,
      ),
      [jointNumbers.collar, loose],
    ];
  };
}

/** A bag hangs on its handle. A chain lies around the neck, so its ends stay. */
function gripPendulum(design: FigureDesign): Grip {
  const { pendulum } = design;
  const gripBody = gripTrunk(design);
  if (pendulum?.hangsOn !== "NECK") return () => [[jointNumbers.pendulum, 1]];
  return (point) => {
    const depth = pendulum.at[1] - point.y;
    const loose = smoothstep(depth, 0, pendulum.length * 0.7);
    return [
      ...gripBody(point).map(
        ([joint, share]) => [joint, share * (1 - loose)] as const,
      ),
      [jointNumbers.pendulum, loose],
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
