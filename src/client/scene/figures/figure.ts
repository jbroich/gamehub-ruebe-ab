import { Group, MathUtils, Matrix4, type Vector3 } from "three";
import {
  type Action,
  Animation,
  jumpSeconds,
  type Moment,
} from "./animation.ts";
import type { FigureDesign } from "./design.ts";
import type { Expression } from "./face-brush.ts";
import type { JointName } from "./joints.ts";
import {
  arePosesEqual,
  copyPose,
  createPose,
  type LegPose,
  mixLeg,
  mixPose,
  type Pose,
} from "./pose.ts";
import { Rig } from "./rig.ts";

/** How long it takes until an action has replaced the one before, in seconds. */
const transitionSeconds: Record<Action, number> = {
  STAND: 0.28,
  WALK: 0.16,
  RUN: 0.13,
  JUMP: 0.07,
  STAGGER: 0.06,
  SHOVE: 0.06,
  FALL: 0.14,
  CHEER: 0.25,
  SULK: 0.4,
  SURF: 0.16,
  DUCK: 0.08,
  SHOCK: 0.1,
  GUARD: 0.22,
  BLOCK: 0.08,
  FEINT: 0.12,
  RIDE: 0.18,
  DRIVE: 0.25,
  ROW: 0.2,
  LISTEN: 0.3,
  STARE: 0.3,
  WEEP: 0.18,
  PUSH: 0.14,
  SNEAK: 0.16,
  BRACE: 0.16,
  READY: 0.14,
  CARRY: 0.06,
  THROW: 0.09,
  HAUL: 0.09,
  REACH: 0.2,
  SAW: 0.1,
  TUG: 0.14,
  PADDLE: 0.16,
  BALANCE: 0.14,
  HEAVE: 0.2,
  ACCUSE: 0.14,
  TRIUMPH: 0.12,
  PELTED: 0.08,
  HOIST: 0.08,
  ROLL: 0.1,
  DOUBLE_TAKE: 0.14,
};

/** Nobody gets up faster than that, not even if somebody shoves them. */
const gettingUpSeconds = 0.1;

/** Whoever comes to rest puts down one foot after the other. */
const secondFootWaits = 0.35;
/** Compared to the distance that a foot has to go to its new place */
const stepHeight = 0.3;

/** From walking to running and back, in seconds */
const hasteSeconds = 0.22;
/**
 * How quickly the feet follow a new speed, in meters per second squared. Pawns
 * change theirs a little slower, but only 30 times per second.
 */
const acceleration = 48;
const longestSlice = 1 / 240;
/** How quickly a figure turns to its heading, as a rate. */
const turnRate = 16;
/** Closer than this, it looks where it should. */
const restAngle = 0.001;
/**
 * A figure counts the time of its action itself, because pawns only change 30
 * times per second. If both differ by more than this, the pawn is right.
 */
const largestDrift = 0.09;
const longAgo = 1000;
const fullTurn = Math.PI * 2;

function isResting(action: Action): boolean {
  return action === "STAND" || action === "CHEER" || action === "SULK";
}

/** A small step, because a foot that only slid into its place would look dead. */
function stepOver(
  target: LegPose,
  from: LegPose,
  to: LegPose,
  progress: number,
  wait: number,
): void {
  const end = wait + 1 - secondFootWaits;
  const share = MathUtils.smoothstep(progress, wait, end);
  const distance = Math.hypot(
    to.forward - from.forward,
    to.outward - from.outward,
  );
  mixLeg(target, from, to, share);
  target.height += distance * stepHeight * 4 * share * (1 - share);
}

/** Goes towards a goal by a distance, but never beyond. */
function approach(value: number, goal: number, distance: number): number {
  const missing = goal - value;
  return Math.abs(missing) <= distance
    ? goal
    : value + Math.sign(missing) * distance;
}

function isGait(action: Action): boolean {
  return action === "WALK" || action === "RUN";
}

/** Nobody runs with something heavy. */
function isSlow(action: Action): boolean {
  return action === "WALK" || action === "HEAVE";
}

function isInAir(action: Action): boolean {
  return action === "JUMP" || action === "FALL";
}

/**
 * A member of the gang on the stage. Whoever moves it only sets where it is, how
 * fast it moves and what it does. How that looks is decided in here.
 */
export class Figure {
  /** Belongs into the scene. */
  readonly object = new Group();
  readonly rig: Rig;
  /** Angle around the vertical axis, at 0 the figure looks south. */
  heading = 0;
  /**
   * In meters per second over the ground. The feet move as fast as this says, so
   * it has to fit how fast the position changes.
   */
  speed = 0;
  /**
   * Where the figure moves, compared to where it looks. Only matters if both
   * differ: whoever is shoved from the front flies backwards.
   */
  course = 0;
  /** How long a jump lasts from the ground to the ground, in seconds. */
  airSeconds = jumpSeconds;
  /** Is called whenever a foot comes down while it walks or runs. */
  onStep: (() => void) | undefined;

  readonly #animation: Animation;
  readonly #showExpression?: (expression: Expression) => void;
  readonly #moment: Moment = {
    action: "STAND",
    seconds: 0,
    speed: 0,
    course: 0,
    turns: 0,
    haste: 0,
    airSeconds: jumpSeconds,
    secondsSinceLanding: longAgo,
    isCalm: false,
  };
  /** What it did before is replaced by what it does now, bit by bit. */
  readonly #before = createPose();
  #secondsSinceChange = longAgo;
  /** Some changes take at least this long, whatever comes next. */
  #leastChangeSeconds = 0;
  readonly #steps = [createPose().leftLeg, createPose().rightLeg] as const;
  /** What the player sees at the moment, and what comes next. */
  readonly #shown = createPose();
  readonly #next = createPose();
  readonly #shownPlace = new Matrix4();
  #shownHeading: number | undefined;

  /**
   * @param showExpression Is called whenever the face changes. Without it, the
   * figure moves just as well, which is all that tests need.
   */
  constructor(
    design: FigureDesign,
    showExpression?: (expression: Expression) => void,
  ) {
    this.rig = new Rig(design);
    this.#animation = new Animation(design, this.rig.stance);
    this.#showExpression = showExpression;
    this.object.add(this.rig.root);
    this.object.scale.setScalar(design.size);
    this.#show(this.rig.stance);
  }

  /** Where the feet are. */
  get position(): Vector3 {
    return this.object.position;
  }

  get action(): Action {
    return this.#moment.action;
  }

  /** For how long the figure has been doing this, in seconds. */
  get actionSeconds(): number {
    return this.#moment.seconds;
  }

  /**
   * Tells what to do from now on. May be called for every frame: whoever already
   * does it just goes on.
   * @param seconds How long the action lasts already, if the game knows. A jump
   * starts below 0, as long as the figure still ducks.
   */
  perform(action: Action, seconds?: number): void {
    const moment = this.#moment;
    if (action === moment.action) {
      // How far an oar is pulled does not depend on the time.
      if (action === "ROW") moment.seconds = seconds ?? moment.seconds;
      const drift = (seconds ?? moment.seconds) - moment.seconds;
      // On a slow computer, time jumps ahead. Only whoever goes back in time
      // begins once more.
      if (drift > largestDrift) moment.seconds += drift;
      if (drift >= -largestDrift) return;
    }

    const isStepping = isGait(action);
    if (isInAir(moment.action) && !isInAir(action)) {
      moment.secondsSinceLanding = 0;
    }
    // Between walking and running, the feet never lose their rhythm.
    if (!isStepping || !isGait(moment.action)) {
      copyPose(this.#before, this.#shown);
      // A bag that went all the way around hangs like one that never did. It
      // must not go the whole way back now.
      const { trunk } = this.#before;
      trunk.pendulumPitch -=
        fullTurn * Math.round(trunk.pendulumPitch / fullTurn);
      this.#secondsSinceChange = 0;
      this.#leastChangeSeconds =
        moment.action === "DUCK" ? gettingUpSeconds : 0;
      moment.haste = isSlow(action) ? 0 : 1;
    }
    if ((isStepping || action === "SNEAK") && moment.action === "STAND") {
      // One foot is already below the body, so the other one goes ahead.
      moment.turns = 0.15;
    }
    moment.action = action;
    moment.seconds = seconds ?? 0;
  }

  /** Puts the figure somewhere else, without letting it turn on the way. */
  place(position: Vector3, heading: number): void {
    this.position.copy(position);
    this.heading = heading;
    this.#shownHeading = heading;
  }

  /**
   * Lets time pass.
   * @param isCalm Leaves out what only moves for the atmosphere.
   * @returns whether the figure looks different than before.
   */
  advance(seconds: number, isCalm: boolean): boolean {
    this.#pass(seconds);
    const moment = this.#moment;
    moment.isCalm = isCalm;
    const next = this.#next;
    this.#animation.pose(next, moment);
    const changeSeconds = Math.max(
      transitionSeconds[this.action],
      this.#leastChangeSeconds,
    );
    const progress = this.#secondsSinceChange / changeSeconds;
    if (progress < 1) this.#mixWithBefore(next, progress);

    this.object.rotation.y = this.#shownHeading ?? this.heading;
    this.object.updateMatrix();
    const isSamePose = arePosesEqual(next, this.#shown);
    const hasChanged =
      !isSamePose || !this.object.matrix.equals(this.#shownPlace);
    this.#shownPlace.copy(this.object.matrix);
    if (!isSamePose) this.#show(next);
    return hasChanged;
  }

  /** At first, `next` still looks like before. Then it changes bit by bit. */
  #mixWithBefore(next: Pose, progress: number): void {
    const before = this.#before;
    const isComingToRest = isResting(this.action);
    if (isComingToRest) {
      // The foot that is in the air anyway goes first.
      const isLeftFirst = before.leftLeg.height > before.rightLeg.height;
      const [left, right] = this.#steps;
      const [leftWait, rightWait] = isLeftFirst
        ? [0, secondFootWaits]
        : [secondFootWaits, 0];
      stepOver(left, before.leftLeg, next.leftLeg, progress, leftWait);
      stepOver(right, before.rightLeg, next.rightLeg, progress, rightWait);
    }
    mixPose(next, before, next, MathUtils.smoothstep(progress, 0, 1));
    if (!isComingToRest) return;
    Object.assign(next.leftLeg, this.#steps[0]);
    Object.assign(next.rightLeg, this.#steps[1]);
  }

  #pass(seconds: number): void {
    const moment = this.#moment;
    moment.seconds += seconds;
    moment.secondsSinceLanding += seconds;
    this.#secondsSinceChange += seconds;
    moment.course = this.course;
    moment.airSeconds = this.airSeconds;
    this.#takeSteps(seconds);
    this.#turn(seconds);
  }

  /**
   * Adds up the steps. Speed and haste change at a steady rate, because the feet
   * would jump otherwise. As long as they do, time passes in small slices, so
   * that the number of frames makes no difference.
   */
  #takeSteps(seconds: number): void {
    const moment = this.#moment;
    const gait = this.#animation.gaitOf(moment.action);
    const turnsBefore = moment.turns;
    const hasteGoal = isSlow(moment.action) ? 0 : 1;
    let left = seconds;
    while (left > 0) {
      const isSteady =
        moment.speed === this.speed && moment.haste === hasteGoal;
      const slice = isSteady ? left : Math.min(left, longestSlice);
      const before = gait.turnsPerSecond(moment.speed, moment.haste);
      moment.speed = approach(moment.speed, this.speed, acceleration * slice);
      moment.haste = approach(moment.haste, hasteGoal, slice / hasteSeconds);
      const after = gait.turnsPerSecond(moment.speed, moment.haste);
      moment.turns += ((before + after) / 2) * slice;
      left -= slice;
    }
    // One foot comes down with every whole turn, the other one in between.
    const hasStepped =
      Math.floor(moment.turns * 2) > Math.floor(turnsBefore * 2);
    if (hasStepped && isGait(moment.action)) this.onStep?.();
    // Large numbers would lose their last digits during a long evening.
    moment.turns %= 1000;
  }

  #turn(seconds: number): void {
    // The first time, there is nothing to turn away from.
    this.#shownHeading ??= this.heading;
    const difference = this.heading - this.#shownHeading;
    // The shorter way around
    const missing = Math.atan2(Math.sin(difference), Math.cos(difference));
    const left = missing * Math.exp(-turnRate * seconds);
    this.#shownHeading =
      Math.abs(left) < restAngle ? this.heading : this.heading - left;
  }

  #show(pose: Pose): void {
    if (pose.expression !== this.#shown.expression) {
      this.#showExpression?.(pose.expression);
    }
    copyPose(this.#shown, pose);
    this.rig.apply(pose);
  }

  /**
   * Where a joint is, in the scene. For things that a figure carries, or for
   * dust below its feet.
   */
  placeOf(joint: JointName, target: Vector3): Vector3 {
    return this.rig.jointOf(joint).getWorldPosition(target);
  }
}
