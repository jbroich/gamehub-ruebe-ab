import {
  Bone,
  Euler,
  MathUtils,
  Matrix4,
  Quaternion,
  Skeleton,
  Vector3,
} from "three";
import {
  type Anatomy,
  kneeAhead,
  kneeDirection,
  measureAnatomy,
  type SideAnatomy,
  treadWith,
  turnBoot,
} from "./anatomy.ts";
import type { FigureDesign, PendulumPlan } from "./design.ts";
import { type JointName, jointNames, jointOn } from "./joints.ts";
import { bootHeight } from "./limbs.ts";
import type { ArmPose, LegPose, Pose, TrunkPose } from "./pose.ts";

/** A leg never gets quite straight, or the knee would snap back and forth. */
const longestReach = 0.9995;

/** What stays the same about a limb, however it moves. */
interface LimbRest {
  readonly upper: Vector3;
  readonly lower: Vector3;
  readonly upperLength: number;
  readonly lowerLength: number;
}

interface SideJoints {
  readonly rest: SideAnatomy;
  readonly arm: LimbRest;
  readonly leg: LimbRest;
  /** Undoes the turn a boot was built with. */
  readonly bootUndone: Quaternion;
  readonly handUndone: Quaternion;
  readonly upperArm: Bone;
  readonly forearm: Bone;
  readonly hand: Bone;
  readonly fist: Bone;
  readonly openHand: Bone;
  readonly thigh: Bone;
  readonly trouserLeg: Bone;
  readonly shin: Bone;
  readonly foot: Bone;
  readonly coatFlap: Bone;
  /** Where the leg ended up, relative to the turned hips. */
  readonly knee: Vector3;
  readonly ankle: Vector3;
}

// Only used while a pose is applied. Reusing them keeps every frame free of new
// objects.
const swell = new Vector3();
const angles = new Euler(0, 0, 0, "YXZ");
const turn = new Quaternion();
const undone = new Quaternion();
const footTurn = new Quaternion();
const looseTurn = new Quaternion();
const hip = new Vector3();
const target = new Vector3();
const looseTarget = new Vector3();
const along = new Vector3();
const ahead = new Vector3();
const bend = new Vector3();
const middle = new Vector3();
const foothold = new Vector3();
const pivot = new Vector3();
const direction = new Vector3();
const tread = { raise: 0, shift: 0 };

function measureLimb(
  start: Vector3,
  middleJoint: Vector3,
  end: Vector3,
): LimbRest {
  return {
    upper: middleJoint.clone().sub(start).normalize(),
    lower: end.clone().sub(middleJoint).normalize(),
    upperLength: middleJoint.distanceTo(start),
    lowerLength: end.distanceTo(middleJoint),
  };
}

/** From 0, as in the stance, to 1, clearly turned away from it. */
function turnOf({ w }: Quaternion): number {
  return MathUtils.smoothstep(1 - Math.abs(w), 0.004, 0.05);
}

/** Zero up to zero, and from there on it rises without a kink. */
function pushOut(distance: number): number {
  return distance > 0 ? distance ** 2 / (distance + 0.12) : 0;
}

/**
 * The joints of a figure. Turns the numbers of a pose into places and angles. A
 * bone only ever turns, so every limb keeps its length whatever the pose says.
 */
export class Rig {
  /** Belongs into the figure. Its children are lifted onto the ground. */
  readonly root = new Bone();
  readonly skeleton: Skeleton;
  readonly stance: Pose;

  readonly #joints = new Map<JointName, Bone>();
  readonly #rests = new Map<Bone, Vector3>();
  readonly #hipsNode = new Bone();
  readonly #chestNode = new Bone();
  readonly #hipsRest: Vector3;
  readonly #chestRest: Vector3;
  readonly #crownRest: Vector3;
  readonly #sides: readonly [SideJoints, SideJoints];
  readonly #bootSize: number;
  readonly #lift: number;
  readonly #trouserSpread: number;
  readonly #collar?: FigureDesign["collar"];
  readonly #collarRest: Vector3;
  readonly #pendulum?: PendulumPlan;
  /** Compared to the chest */
  readonly #burstRest: Vector3;
  /** Compared to the joint that it hangs on */
  readonly #pendulumRest: Vector3;
  /** From the hand with the pendulum down to the hips */
  readonly #carriers: readonly Bone[];
  readonly #hasClosedHands: boolean;

  constructor(design: FigureDesign, anatomy: Anatomy = measureAnatomy(design)) {
    const { waist, crown, coat, hip: hipPlace, body } = design;
    const { collar, pendulum, fist } = design;
    this.stance = anatomy.stance;
    this.#bootSize = design.boot.size;
    this.#lift = anatomy.lift;
    this.#trouserSpread = design.trousers?.spread ?? 0;
    this.#collar = collar;
    this.#collarRest = new Vector3(...(collar ?? crown).at);
    this.#pendulum = pendulum;
    this.#hasClosedHands = fist.isAlwaysClosed ?? false;
    this.#hipsRest = new Vector3(0, hipPlace[1], 0);
    const waistHeight = (waist.from + waist.to) / 2;
    const [bendX, bendZ] = body.bendAt(waistHeight);
    this.#chestRest = new Vector3(bendX, waistHeight, bendZ);
    this.#crownRest = new Vector3(...crown.at);
    const crownTip = this.#crownRest.clone();
    crownTip.y += crown.length * 0.4;

    this.root.position.y = anatomy.lift;
    this.#place(this.#hipsNode, this.root, this.#hipsRest);
    this.#place(this.#chestNode, this.#hipsNode, this.#chestRest);
    // The surface swells when the figure breathes, its limbs do not. So the
    // surface has joints of its own, which nothing else hangs on.
    this.#add("hips", this.#hipsNode, this.#hipsRest);
    this.#add("chest", this.#chestNode, this.#chestRest);
    const crownJoint = this.#add("crown", this.#chestNode, this.#crownRest);
    this.#add("crownTip", crownJoint, crownTip);

    const hinge = coat?.hinge ?? waistHeight;
    this.#add("coatBack", this.#hipsNode, new Vector3(0, hinge, -0.3));
    this.#sides = [anatomy.left, anatomy.right].map((side) =>
      this.#addSide(side, hinge),
    ) as [SideJoints, SideJoints];
    // Everyone has these joints, so that all skeletons are alike.
    this.#add("collar", this.#chestNode, this.#collarRest);
    const burstRest = new Vector3(...(design.burst ?? crown.at));
    const burst = this.#add("burst", this.#chestNode, burstRest);
    this.#burstRest = burst.position.clone();
    const [left] = this.#sides;
    const { upperArm, forearm, hand } = left;
    const pendulumJoint = this.#add(
      "pendulum",
      pendulum?.hangsOn === "NECK" ? this.#hipsNode : hand,
      pendulum ? new Vector3(...pendulum.at) : left.rest.arm.end,
    );
    this.#pendulumRest = pendulumJoint.position.clone();
    this.#carriers = [hand, forearm, upperArm, this.#chestNode, this.#hipsNode];

    const bones = jointNames.map((name) => this.jointOf(name));
    this.root.updateMatrixWorld(true);
    // The parts were built without the lift, so the joints forget it as well.
    const lift = new Matrix4().makeTranslation(0, anatomy.lift, 0);
    this.skeleton = new Skeleton(
      bones,
      bones.map((bone) => bone.matrixWorld.clone().invert().multiply(lift)),
    );
  }

  jointOf(name: JointName): Bone {
    const joint = this.#joints.get(name);
    if (!joint) throw new Error(`There is no joint ${name}`);
    return joint;
  }

  /** `rest` is where the joint is in the stance, before the lift. */
  #place(bone: Bone, parent: Bone, rest: Vector3): Bone {
    const parentRest = this.#rests.get(parent);
    bone.position.copy(rest);
    if (parentRest) bone.position.sub(parentRest);
    this.#rests.set(bone, rest);
    parent.add(bone);
    return bone;
  }

  #add(name: JointName, parent: Bone, rest: Vector3): Bone {
    const bone = new Bone();
    bone.name = name;
    this.#joints.set(name, bone);
    return this.#place(bone, parent, rest);
  }

  #addSide(rest: SideAnatomy, hinge: number): SideJoints {
    const { side, arm, leg } = rest;
    const upperArm = this.#add(
      jointOn(side, "UpperArm"),
      this.#chestNode,
      arm.start,
    );
    const forearm = this.#add(jointOn(side, "Forearm"), upperArm, arm.middle);
    const hand = this.#add(jointOn(side, "Hand"), forearm, arm.end);
    const thigh = this.#add(jointOn(side, "Thigh"), this.#hipsNode, leg.start);
    const shin = this.#add(jointOn(side, "Shin"), thigh, leg.middle);
    return {
      rest,
      arm: measureLimb(arm.start, arm.middle, arm.end),
      leg: measureLimb(leg.start, leg.middle, leg.end),
      bootUndone: rest.boot.clone().invert(),
      handUndone: rest.hand.clone().invert(),
      upperArm,
      forearm,
      hand,
      fist: this.#add(jointOn(side, "Fist"), hand, arm.end),
      openHand: this.#add(jointOn(side, "OpenHand"), hand, arm.end),
      thigh,
      trouserLeg: this.#add(
        jointOn(side, "TrouserLeg"),
        this.#hipsNode,
        leg.start,
      ),
      shin,
      foot: this.#add(jointOn(side, "Foot"), shin, leg.end),
      coatFlap: this.#add(
        side === -1 ? "coatLeft" : "coatRight",
        this.#hipsNode,
        new Vector3(side * 0.35, hinge, 0),
      ),
      knee: new Vector3(),
      ankle: new Vector3(),
    };
  }

  /** Takes a pose. The same pose always leads to the same joints. */
  apply(pose: Pose): void {
    this.#applyTrunk(pose.trunk);
    const [left, right] = this.#sides;
    this.#applyArm(left, pose.leftArm, pose.hasOpenHands);
    this.#applyArm(right, pose.rightArm, pose.hasOpenHands);
    this.#applyLeg(left, pose.leftLeg, pose.trunk.looseFeet);
    this.#applyLeg(right, pose.rightLeg, pose.trunk.looseFeet);
    this.#applyCoat(pose.trunk.coatTrail);
    this.#applyCollar(pose.trunk);
    this.#applyPendulum(pose.trunk);
    this.#applyBurst(pose.burst);
  }

  #applyTrunk(trunk: TrunkPose): void {
    const { breath } = trunk;
    this.root.scale.set(1 + breath, 1 - breath * 1.4, 1 + breath);
    this.root.position.y = this.#lift * this.root.scale.y;
    swell.set(1 + trunk.swell, 1 - trunk.swell * 1.4, 1 + trunk.swell);
    const hipsNode = this.#hipsNode;
    const chestNode = this.#chestNode;
    hipsNode.position.set(
      this.#hipsRest.x + trunk.sideways,
      this.#hipsRest.y + trunk.up,
      this.#hipsRest.z + trunk.forward,
    );
    hipsNode.quaternion.setFromEuler(
      angles.set(trunk.pitch, trunk.turn, -trunk.roll),
    );
    chestNode.quaternion.setFromEuler(
      angles.set(trunk.chestPitch, trunk.chestTurn, -trunk.chestRoll),
    );
    this.jointOf("hips").scale.copy(swell);
    const chest = this.jointOf("chest");
    chest.scale.copy(swell);
    this.#swellOut(chest, this.#chestRest, this.#chestRest);
    const crown = this.jointOf("crown");
    this.#swellOut(crown, this.#crownRest, this.#chestRest);
    crown.quaternion.setFromEuler(
      angles.set(trunk.crownPitch * 0.45, 0, -trunk.crownRoll * 0.45),
    );
    this.jointOf("crownTip").quaternion.setFromEuler(
      angles.set(trunk.crownPitch * 0.55, 0, -trunk.crownRoll * 0.55),
    );
  }

  /** Moves a joint along with the surface that swells around the hips. */
  #swellOut(joint: Bone, rest: Vector3, parentRest: Vector3): void {
    joint.position
      .copy(rest)
      .sub(this.#hipsRest)
      .multiply(swell)
      .add(this.#hipsRest)
      .sub(parentRest);
  }

  #applyCollar({ crownPitch, crownRoll, coatTrail }: TrunkPose): void {
    if (!this.#collar) return;
    const { sway, lift } = this.#collar;
    const collar = this.jointOf("collar");
    this.#swellOut(collar, this.#collarRest, this.#chestRest);
    collar.position.y += lift * coatTrail;
    collar.quaternion.setFromEuler(
      angles.set(crownPitch * sway, 0, -crownRoll * sway),
    );
  }

  #applyPendulum(trunk: TrunkPose): void {
    const pendulum = this.#pendulum;
    if (!pendulum) return;
    const { pendulumPitch, pendulumRoll } = trunk;
    const joint = this.jointOf("pendulum");
    if (pendulum.hangsOn === "NECK") {
      // It hangs straight down when the body leans forward. When the body leans
      // back, the belly is in the way.
      const pitch = Math.max(0, trunk.pitch + pendulumPitch);
      joint.quaternion.setFromEuler(
        angles.set(-pitch, 0, trunk.roll + pendulumRoll),
      );
      return;
    }
    // Follows the arm from the hand to the hips, to find out where the hand is
    // and how it is turned.
    pivot.copy(this.#pendulumRest);
    turn.identity();
    for (const bone of this.#carriers) {
      pivot.applyQuaternion(bone.quaternion).add(bone.position);
      turn.premultiply(bone.quaternion);
    }
    undone.copy(turn).invert();
    joint.quaternion
      .setFromEuler(
        angles.set(-pendulumPitch, trunk.turn + trunk.chestTurn, pendulumRoll),
      )
      .premultiply(undone);
    // Whatever touches the ground stays on it, and the hand slides down along
    // the handle.
    const reach = Math.cos(pendulumPitch) * Math.cos(pendulumRoll);
    const lowest = pivot.y - pendulum.length * Math.max(0, reach);
    const sunk = Math.max(0, -this.#lift - lowest);
    direction.set(0, sunk, 0).applyQuaternion(undone);
    joint.position.copy(this.#pendulumRest).add(direction);
  }

  /** Everything flies apart, rises a little and falls. */
  #applyBurst(progress: number): void {
    const burst = this.jointOf("burst");
    const isFlying = progress > 0 && progress < 1;
    burst.scale.setScalar(isFlying ? 0.45 + 1.1 * Math.sqrt(progress) : 0);
    burst.position.copy(this.#burstRest);
    burst.position.y += 1.2 * progress - 2.2 * progress ** 2;
  }

  #applyArm(joints: SideJoints, pose: ArmPose, hasOpenHands: boolean): void {
    const { rest, arm, upperArm, forearm, hand } = joints;
    this.#swellOut(upperArm, rest.arm.start, this.#chestRest);
    direction
      .set(pose.upperX * rest.side, pose.upperY, pose.upperZ)
      .normalize();
    upperArm.quaternion.setFromUnitVectors(arm.upper, direction);
    direction
      .set(pose.lowerX * rest.side, pose.lowerY, pose.lowerZ)
      .normalize()
      .applyQuaternion(undone.copy(upperArm.quaternion).invert());
    forearm.quaternion.setFromUnitVectors(arm.lower, direction);
    hand.quaternion
      .copy(rest.hand)
      .multiply(
        turn.setFromEuler(
          angles.set(-pose.wristBend, pose.wristTurn * rest.side, 0),
        ),
      )
      .multiply(joints.handUndone);
    const isOpen = hasOpenHands && !this.#hasClosedHands;
    joints.fist.scale.setScalar(isOpen ? 0 : 1);
    joints.openHand.scale.setScalar(isOpen ? 1 : 0);
  }

  #applyLeg(joints: SideJoints, pose: LegPose, looseFeet: number): void {
    const { rest, leg, thigh, trouserLeg, shin, foot, knee, ankle } = joints;
    const { side } = rest;
    const hips = this.#hipsNode;
    treadWith(tread, pose.pitch, this.#bootSize);
    target.set(
      side * (pose.outward + Math.sin(pose.toesOut) * tread.shift),
      pose.height + tread.raise + bootHeight * this.#bootSize - this.#lift,
      pose.forward + Math.cos(pose.toesOut) * tread.shift,
    );
    turnBoot(footTurn, pose.pitch, pose.toesOut, side);
    ahead.copy(kneeAhead);
    if (looseFeet !== 0) {
      looseTarget
        .copy(target)
        .sub(this.#hipsRest)
        .applyQuaternion(hips.quaternion)
        .add(hips.position);
      target.lerp(looseTarget, looseFeet);
      looseTurn.copy(hips.quaternion).multiply(footTurn);
      footTurn.slerp(looseTurn, looseFeet);
      direction.copy(kneeAhead).applyQuaternion(hips.quaternion);
      ahead.lerp(direction, looseFeet).normalize();
    }

    undone.copy(hips.quaternion).invert();
    thigh.position.copy(rest.leg.start).sub(this.#hipsRest);
    this.#solveLeg(joints, pose.kneeOut);
    // In the stance, the thighs are a bit too thick for the trousers. That is
    // part of the approved look, but with every step they would show more.
    const spread = this.#trouserSpread * turnOf(thigh.quaternion);
    if (spread > 0) {
      thigh.position.x -= side * spread;
      this.#solveLeg(joints, pose.kneeOut);
    }
    trouserLeg.position.copy(thigh.position);
    trouserLeg.position.x += side * spread * 2;
    trouserLeg.quaternion.copy(thigh.quaternion);

    knee.copy(middle).sub(hips.position).applyQuaternion(undone);
    ankle.copy(foothold).sub(hips.position).applyQuaternion(undone);
    undone.premultiply(turn.copy(thigh.quaternion).invert());
    direction.copy(foothold).sub(middle).normalize().applyQuaternion(undone);
    shin.quaternion.setFromUnitVectors(leg.lower, direction);
    undone.premultiply(turn.copy(shin.quaternion).invert());
    foot.quaternion.copy(undone).multiply(footTurn).multiply(joints.bootUndone);
  }

  /**
   * Bends the knee so that the foot gets to `target`, or as close as possible.
   * Leaves the places of knee and foot in `middle` and `foothold`.
   */
  #solveLeg({ rest, leg, thigh }: SideJoints, kneeOut: number): void {
    const hips = this.#hipsNode;
    hip
      .copy(thigh.position)
      .applyQuaternion(hips.quaternion)
      .add(hips.position);
    along.copy(target).sub(hip);
    // Both parts of the leg and the way to the foot make a triangle.
    const { upperLength, lowerLength } = leg;
    const distance = Math.min(
      Math.max(along.length(), Math.abs(upperLength - lowerLength) + 0.02),
      (upperLength + lowerLength) * longestReach,
    );
    along.normalize();
    kneeDirection(bend, along, kneeOut, rest.side, ahead);
    const beforeKnee =
      (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
    const besides = Math.sqrt(Math.max(0, upperLength ** 2 - beforeKnee ** 2));
    middle
      .copy(hip)
      .addScaledVector(along, beforeKnee)
      .addScaledVector(bend, besides);
    foothold.copy(hip).addScaledVector(along, distance);
    direction.copy(middle).sub(hip).normalize().applyQuaternion(undone);
    thigh.quaternion.setFromUnitVectors(leg.upper, direction);
  }

  /** The legs push the coat aside from below, and the wind blows it back. */
  #applyCoat(trail: number): void {
    let backwards = 0;
    for (const { rest, coatFlap, knee, ankle } of this.#sides) {
      const height = coatFlap.position.y;
      const forwards = Math.max(
        Math.atan2(pushOut(knee.z - 0.1), height - knee.y),
        Math.atan2(pushOut(ankle.z - 0.3), height - ankle.y),
      );
      const sideways = Math.atan2(
        pushOut(Math.abs(knee.x) - 0.4),
        height - knee.y,
      );
      backwards = Math.max(
        backwards,
        Math.atan2(pushOut(-knee.z - 0.2), height - knee.y),
        Math.atan2(pushOut(-ankle.z - 0.25), height - ankle.y),
      );
      coatFlap.quaternion.setFromEuler(
        angles.set(
          trail * 0.3 - forwards,
          0,
          rest.side * (sideways + trail * 0.22),
        ),
      );
    }
    this.jointOf("coatBack").quaternion.setFromEuler(
      angles.set(backwards + trail * 0.6, 0, 0),
    );
  }
}
