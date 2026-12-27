import { MathUtils } from "three";
import { createStraightArm } from "./clip.ts";
import {
  type ArmPose,
  type LegPose,
  type LimbPose,
  mixArm,
  type Pose,
} from "./pose.ts";

const { clamp, lerp, smoothstep } = MathUtils;

/**
 * Numbers that describe how someone walks or runs. Lengths are as in the design,
 * angles in radians. Two gaits can be mixed number by number.
 */
export interface GaitNumbers {
  /** How far two steps lead at the usual speed. */
  readonly stride: number;
  /** Which part of the time each foot is on the ground. Runners need little. */
  readonly contact: number;
  /** How far ahead of the hips a foot comes down. */
  readonly reach: number;
  /** How far the toes point up when the heel comes down. */
  readonly heelStrike: number;
  /** How far the heel is up when the foot leaves the ground. */
  readonly pushOff: number;
  readonly lift: number;
  /** Swings the heel up behind the back before the knee comes forward. */
  readonly kick: number;
  /** Distance of the feet from the middle. */
  readonly width: number;
  readonly toesOut: number;
  readonly kneeOut: number;
  /** How much lower the hips are than in the stance. */
  readonly crouch: number;
  /** Runners are lowest in the middle of a step, walkers are highest there. */
  readonly bounce: number;
  /** From 0, a smooth wave, to almost 1, a sudden drop with every step. */
  readonly stomp: number;
  readonly sway: number;
  readonly roll: number;
  readonly hipTwist: number;
  readonly chestTwist: number;
  readonly lean: number;
  readonly chestLean: number;
  readonly nod: number;
  readonly squash: number;
  /** From 0, arms that swing, to almost 1, arms that jerk from end to end. */
  readonly armJerk: number;
  /** How much later than the legs the arms come, as a part of two steps. */
  readonly armDelay: number;
  /** Turns the fists inwards while they are in front. */
  readonly fistTurn: number;
  /** How far leaves and stalk are blown back. */
  readonly crownTrail: number;
  readonly crownWhip: number;
  readonly coatTrail: number;
}

/** How something swings along that hangs down. All angles are in radians. */
export interface PendulumSwing {
  /** How far it is left behind. */
  readonly trail: number;
  /** Follows the left arm, a little later. */
  readonly withArm: number;
  /** Is thrown ahead by every single step. */
  readonly withStep: number;
  /** From side to side, together with the weight of the body */
  readonly sideways: number;
}

export interface GaitPlan extends GaitNumbers {
  /** The usual speed in meters per second. Slower means smaller steps. */
  readonly speed: number;
  /** Only for those who have a pendulum, see `FigureDesign`. */
  readonly pendulum?: PendulumSwing;
  readonly leftArm: ArmSwing;
  readonly rightArm: ArmSwing;
}

export interface ArmSwing {
  readonly front: LimbPose;
  readonly back: LimbPose;
}

interface ArmEnds {
  readonly front: ArmPose;
  readonly back: ArmPose;
}

const round = Math.PI * 2;
const hangingStill: PendulumSwing = {
  trail: 0,
  withArm: 0,
  withStep: 0,
  sideways: 0,
};
/** How much later than the arm a bag comes, as a part of two steps. */
const pendulumDelay = 0.12;

/** A cosine whose way down is shorter than its way up. Both are 1 at 0. */
function waveAt(phase: number, suddenness: number): number {
  return Math.cos(
    round * phase + suddenness * Math.sin(round * phase + suddenness),
  );
}

/** Stays longer at both ends of a swing and rushes from one to the other. */
function jerk(value: number, strength: number): number {
  const rushed = Math.tanh(value * 3.2) / Math.tanh(3.2);
  return lerp(value, rushed, strength);
}

/** Walking and running of one figure, and everything in between. */
export class Gait {
  readonly #walk: GaitPlan;
  readonly #run: GaitPlan;
  readonly #size: number;
  readonly #arms: Record<
    "walk" | "run",
    { readonly left: ArmEnds; readonly right: ArmEnds }
  >;
  /** The mixed numbers of this moment, so that no frame needs a new object. */
  readonly #now: { -readonly [Key in keyof GaitNumbers]: number };
  readonly #keys: readonly (keyof GaitNumbers)[];
  readonly #front: ArmPose;
  readonly #back: ArmPose;

  constructor(walk: GaitPlan, run: GaitPlan, size: number) {
    this.#walk = walk;
    this.#run = run;
    this.#size = size;
    const endsOf = ({ front, back }: ArmSwing): ArmEnds => ({
      front: createStraightArm(front),
      back: createStraightArm(back),
    });
    const armsOf = ({ leftArm, rightArm }: GaitPlan) => ({
      left: endsOf(leftArm),
      right: endsOf(rightArm),
    });
    this.#arms = { walk: armsOf(walk), run: armsOf(run) };
    const { speed, pendulum, leftArm, rightArm, ...numbers } = walk;
    this.#now = { ...numbers };
    this.#keys = Object.keys(numbers) as (keyof GaitNumbers)[];
    this.#front = createStraightArm(leftArm.front);
    this.#back = createStraightArm(rightArm.back);
  }

  /**
   * How many times per second both feet take their turn.
   * @param haste From 0, walking, to 1, running
   */
  turnsPerSecond(speed: number, haste: number): number {
    // Mixing the turns instead of the strides keeps this a straight line, which
    // makes it possible to add up turns without small time steps.
    return lerp(
      turnsPerSecondOf(this.#walk, speed, this.#size),
      turnsPerSecondOf(this.#run, speed, this.#size),
      haste,
    );
  }

  /**
   * Writes a moment of walking or running into `pose`.
   * @param turns How many times both feet took their turn so far
   */
  apply(pose: Pose, turns: number, speed: number, haste: number): void {
    const now = this.#now;
    for (const key of this.#keys) {
      now[key] = lerp(this.#walk[key], this.#run[key], haste);
    }
    // Feet on the ground move back exactly as fast as the figure moves ahead.
    const turnsPerSecond = this.turnsPerSecond(speed, haste);
    const stride = turnsPerSecond > 0 ? speed / this.#size / turnsPerSecond : 0;
    const effort = clamp(stride / now.stride, 0, 1);

    this.#applyLeg(pose.rightLeg, turns, stride, effort);
    this.#applyLeg(pose.leftLeg, turns + 0.5, stride, effort);
    this.#applyTrunk(pose, turns, effort);
    this.#applyPendulum(pose, turns, haste, effort);

    const swing = Math.cos(round * (turns - now.armDelay));
    const { left, right } = this.#arms.walk;
    const { left: runLeft, right: runRight } = this.#arms.run;
    this.#applyArm(pose.leftArm, left, runLeft, haste, swing * effort);
    this.#applyArm(pose.rightArm, right, runRight, haste, -swing * effort);
    pose.hasOpenHands = false;
  }

  #applyLeg(leg: LegPose, turns: number, stride: number, effort: number): void {
    const now = this.#now;
    const phase = turns - Math.floor(turns);
    const reach = now.reach * effort;
    const heelStrike = now.heelStrike * effort;
    const pushOff = now.pushOff * effort;
    leg.outward = now.width;
    leg.toesOut = now.toesOut;
    leg.kneeOut = now.kneeOut;
    if (phase < now.contact) {
      const share = phase / now.contact;
      leg.forward = reach - stride * phase;
      leg.height = 0;
      leg.pitch =
        -heelStrike * (1 - smoothstep(share, 0, 0.28)) +
        pushOff * Math.max(0, (share - 0.4) / 0.6) ** 2;
      return;
    }
    const swinging = 1 - now.contact;
    const share = (phase - now.contact) / swinging;
    const back = reach - stride * now.contact;
    // Leaves and reaches the ground with the speed of the ground, so that the
    // foot does not scrape over it.
    const slope = -stride * swinging;
    const left = 1 - share;
    const eased = share * share * (3 - 2 * share);
    leg.forward =
      lerp(back, reach, eased) + slope * share * left * (left - share);
    leg.height =
      effort *
      (now.lift * Math.sin(Math.PI * share) ** 1.3 +
        now.kick * Math.sin(Math.PI * Math.min(1, share * 1.5)) ** 2);
    const kick = now.kick * effort * 1.6 * Math.sin(Math.PI * share) * left;
    leg.pitch = lerp(pushOff, -heelStrike, smoothstep(share, 0.05, 0.9)) + kick;
  }

  #applyTrunk({ trunk }: Pose, turns: number, effort: number): void {
    const now = this.#now;
    // Both waves are at their peak in the middle of a step on the right foot.
    const onRight = turns - now.contact / 2;
    const step = waveAt(onRight * 2, now.stomp) * effort;
    const side = waveAt(onRight, now.stomp * 0.6) * effort;
    const twist = Math.cos(round * turns) * effort;
    trunk.sideways = now.sway * side;
    trunk.up = -now.crouch * effort - now.bounce * step;
    trunk.forward = 0;
    trunk.pitch = now.lean * effort;
    trunk.turn = -now.hipTwist * twist;
    trunk.roll = now.roll * side;
    trunk.chestPitch = now.chestLean * effort + now.nod * step;
    trunk.chestTurn = (now.hipTwist + now.chestTwist) * twist;
    trunk.chestRoll = -now.roll * 0.6 * side;
    trunk.swell = now.squash * step;
    const late = onRight - 0.09;
    trunk.crownPitch =
      -now.crownTrail * effort +
      now.crownWhip * waveAt(late * 2, now.stomp) * effort;
    trunk.crownRoll = -now.crownWhip * 0.7 * waveAt(late, 0) * effort;
    trunk.coatTrail = now.coatTrail * effort * (1 + 0.25 * waveAt(late * 2, 0));
    trunk.looseFeet = 0;
  }

  #applyPendulum(
    { trunk }: Pose,
    turns: number,
    haste: number,
    effort: number,
  ): void {
    const { pendulum: walk = hangingStill } = this.#walk;
    const { pendulum: run = hangingStill } = this.#run;
    const now = this.#now;
    const late = turns - pendulumDelay;
    const arm = Math.cos(round * (late - now.armDelay));
    const weight = late - now.contact / 2;
    trunk.pendulumPitch =
      effort *
      (lerp(walk.withArm, run.withArm, haste) * arm +
        lerp(walk.withStep, run.withStep, haste) * waveAt(weight * 2, 0) -
        lerp(walk.trail, run.trail, haste));
    trunk.pendulumRoll =
      -effort * lerp(walk.sideways, run.sideways, haste) * waveAt(weight, 0);
  }

  #applyArm(
    arm: ArmPose,
    walk: ArmEnds,
    run: ArmEnds,
    haste: number,
    swing: number,
  ): void {
    mixArm(this.#front, walk.front, run.front, haste);
    mixArm(this.#back, walk.back, run.back, haste);
    const share = (1 + jerk(swing, this.#now.armJerk)) / 2;
    mixArm(arm, this.#back, this.#front, share);
    arm.wristTurn = this.#now.fistTurn * share;
  }
}

function turnsPerSecondOf(
  { speed: usualSpeed, stride }: GaitPlan,
  speed: number,
  size: number,
): number {
  if (speed <= 0) return 0;
  // Whoever slows down takes smaller steps and fewer of them.
  const effort = clamp(Math.sqrt(speed / usualSpeed), 0.3, 1.1);
  return speed / size / (stride * effort);
}
