import type { Expression } from "./face-brush.ts";
import {
  addPose,
  combinePoses,
  copyPose,
  createArmPose,
  createPose,
  type LimbPose,
  mixPose,
  type Pose,
} from "./pose.ts";

type Triple = readonly [first: number, second: number, third: number];

/**
 * A pose as it is written down by hand. Whatever is missing stays as in the
 * stance of the figure.
 */
export interface Sketch {
  /** Moves the hips to the right side of the picture, up and forward. */
  readonly hips?: Triple;
  /** Turns the hips forward, around the vertical axis and to the right side. */
  readonly tilt?: Triple;
  /** The same for the chest, on top of the hips. */
  readonly chest?: Triple;
  /** Forward and to the right side. */
  readonly crown?: readonly [pitch: number, roll: number];
  readonly leftArm?: LimbPose;
  readonly rightArm?: LimbPose;
  /**
   * Bends both hands towards their palms and turns them around the forearm. An
   * arm that is raised to the front shows its palm to the sky. With a turn of
   * -1.6, both palms look at each other, with -3.1 to the ground.
   */
  readonly wrists?: readonly [bend: number, turn: number];
  readonly leftFoot?: Step;
  readonly rightFoot?: Step;
  readonly swell?: number;
  readonly coatTrail?: number;
  /** Swings a bag or a chain forward and to the right side of the picture. */
  readonly pendulum?: readonly [pitch: number, roll: number];
  readonly looseFeet?: number;
  readonly hasOpenHands?: boolean;
  readonly expression?: Expression;
  /** Rises from 0 to 1 while something flies that burst off the head. */
  readonly burst?: number;
}

/** `pitch` is positive on the toes and negative on the heel. */
export type Step = readonly [
  outward: number,
  height: number,
  forward: number,
  pitch?: number,
];

export function createSketched(stance: Pose, sketch: Sketch): Pose {
  const pose = createPose();
  copyPose(pose, stance);
  const { trunk } = pose;
  const { hips, tilt, chest, crown, pendulum } = sketch;
  const { leftArm, rightArm, wrists } = sketch;
  if (hips) [trunk.sideways, trunk.up, trunk.forward] = hips;
  if (tilt) [trunk.pitch, trunk.turn, trunk.roll] = tilt;
  if (chest) [trunk.chestPitch, trunk.chestTurn, trunk.chestRoll] = chest;
  if (crown) [trunk.crownPitch, trunk.crownRoll] = crown;
  if (pendulum) [trunk.pendulumPitch, trunk.pendulumRoll] = pendulum;
  trunk.swell = sketch.swell ?? 0;
  trunk.coatTrail = sketch.coatTrail ?? 0;
  trunk.looseFeet = sketch.looseFeet ?? 0;
  if (leftArm) Object.assign(pose.leftArm, createStraightArm(leftArm));
  if (rightArm) Object.assign(pose.rightArm, createStraightArm(rightArm));
  if (wrists) {
    for (const arm of [pose.leftArm, pose.rightArm]) {
      [arm.wristBend, arm.wristTurn] = wrists;
    }
  }
  for (const [leg, step] of [
    [pose.leftLeg, sketch.leftFoot],
    [pose.rightLeg, sketch.rightFoot],
  ] as const) {
    if (!step) continue;
    [leg.outward, leg.height, leg.forward] = step;
    leg.pitch = step[3] ?? 0;
    leg.toesOut = 0.2;
    leg.kneeOut = 0.25;
  }
  pose.hasOpenHands = sketch.hasOpenHands ?? false;
  pose.expression = sketch.expression ?? "CALM";
  pose.burst = sketch.burst ?? 0;
  return pose;
}

/** With directions of length 1, halfway between two arms is really halfway. */
export function createStraightArm([upper, lower]: LimbPose) {
  const straighten = ([x, y, z]: Triple): Triple => {
    const length = Math.hypot(x, y, z);
    return [x / length, y / length, z / length];
  };
  return createArmPose([straighten(upper), straighten(lower)]);
}

/** A sketch and when it is reached, in seconds. */
export type Key = readonly [at: number, sketch: Sketch];

export interface ClipPlan {
  readonly keys: readonly Key[];
  /** If given, the clip starts again after this time. */
  readonly loopSeconds?: number;
}

interface Frame {
  readonly at: number;
  readonly pose: Pose;
  /** How fast every number changes at this moment. */
  readonly slope: Pose;
}

/** A movement between hand-written poses, without any stop on the way. */
export class Clip {
  readonly #frames: readonly Frame[];
  readonly #loopSeconds?: number;

  constructor(stance: Pose, { keys, loopSeconds }: ClipPlan) {
    const poses = keys.map(([at, sketch]) => ({
      at,
      pose: createSketched(stance, sketch),
    }));
    const [first] = poses;
    if (!first) throw new Error("A clip needs at least one key");
    this.#loopSeconds = loopSeconds;
    if (loopSeconds !== undefined) {
      if (first.at !== 0) throw new Error("A loop has to start at 0");
      // The first pose once more at the end closes the loop.
      poses.push({ at: loopSeconds, pose: first.pose });
    }
    this.#frames = poses.map(({ at, pose }, index) => {
      const isEdge = index === 0 || index === poses.length - 1;
      const [before, after] = !isEdge
        ? [poses[index - 1], poses[index + 1]]
        : loopSeconds !== undefined
          ? [poses.at(-2), poses[1]]
          : [undefined, undefined];
      if (!before || !after) return { at, pose, slope: createPose(0) };
      // Around the edge of a loop, times are one round apart.
      const secondsBefore = index === 0 ? at + (loopSeconds ?? 0) : at;
      const timeBefore = secondsBefore - before.at;
      const timeAfter = isEdge && index > 0 ? after.at : after.at - at;
      const slope = combinePoses(
        [before.pose, pose, after.pose],
        ([from = 0, here = 0, to = 0]) =>
          slopeAt((here - from) / timeBefore, (to - here) / timeAfter),
      );
      return { at, pose, slope };
    });
  }

  /** The time of the last key. Without a loop, nothing happens after it. */
  get seconds(): number {
    return this.#frames.at(-1)?.at ?? 0;
  }

  /** Writes the pose at this time into `target`. */
  sample(target: Pose, seconds: number): void {
    const loop = this.#loopSeconds;
    const time =
      loop === undefined ? seconds : ((seconds % loop) + loop) % loop;
    let next = 0;
    while (next < this.#frames.length && this.#frameAt(next).at <= time) next++;
    if (next === 0) return copyPose(target, this.#frameAt(0).pose);
    const from = this.#frameAt(next - 1);
    if (next === this.#frames.length) return copyPose(target, from.pose);
    const to = this.#frameAt(next);
    const duration = to.at - from.at;
    const share = (time - from.at) / duration;
    // A cubic curve that arrives and leaves with the given slopes
    const eased = share * share * (3 - 2 * share);
    mixPose(target, from.pose, to.pose, eased);
    target.hasOpenHands = from.pose.hasOpenHands;
    target.expression = from.pose.expression;
    const { burst } = from.pose;
    target.burst = burst + Math.max(0, to.pose.burst - burst) * share;
    const left = 1 - share;
    addPose(target, from.slope, share * left * left * duration);
    addPose(target, to.slope, -share * share * left * duration);
  }

  #frameAt(index: number): Frame {
    const frame = this.#frames[index];
    if (!frame) throw new Error(`There is no frame ${index}`);
    return frame;
  }
}

/**
 * Between two changes in the same direction, a number moves on without a stop.
 * Where it turns around, it stops, so it never goes further than written down.
 */
function slopeAt(before: number, after: number): number {
  if (before * after <= 0) return 0;
  return (2 * before * after) / (before + after);
}
