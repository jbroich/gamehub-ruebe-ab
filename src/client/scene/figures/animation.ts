import { MathUtils } from "three";
import type { Brawl } from "./brawls/brawl.ts";
import type { Finale } from "./finales/finale.ts";
import { Clip, type ClipPlan } from "./clip.ts";
import type { FigureDesign } from "./design.ts";
import { Gait } from "./gait.ts";
import { balanceClip } from "./balance.ts";
import { listenClip } from "./listen.ts";
import { paddleClip } from "./paddle.ts";
import { accuseClip, heaveClip, hoistClip } from "./porters.ts";
import { copyPose, createPose, mixArm, mixLeg, type Pose } from "./pose.ts";
import type { Riding } from "./rides/riding.ts";
import { pushClip } from "./push.ts";
import { doubleTake } from "./rolls/double-take.ts";
import { shockClip } from "./shock.ts";
import { stareClip, weepClip } from "./tears.ts";
import type { Tugging } from "./tugging/tugging.ts";

const { clamp, lerp, smoothstep } = MathUtils;

export const actions = [
  "STAND",
  "WALK",
  "RUN",
  "JUMP",
  "STAGGER",
  "SHOVE",
  "FALL",
  "CHEER",
  "SULK",
  "SURF",
  "DUCK",
  "SHOCK",
  "GUARD",
  "BLOCK",
  "FEINT",
  "RIDE",
  "DRIVE",
  "ROW",
  "LISTEN",
  "STARE",
  "WEEP",
  "PUSH",
  "SNEAK",
  "BRACE",
  "READY",
  "CARRY",
  "THROW",
  "HAUL",
  "REACH",
  "SAW",
  "TUG",
  "PADDLE",
  "BALANCE",
  "HEAVE",
  "ACCUSE",
  "TRIUMPH",
  "PELTED",
  "HOIST",
  "ROLL",
  "DOUBLE_TAKE",
] as const;
export type Action = (typeof actions)[number];

/** How long the feet are off the ground in the jump as it was written down. */
export const jumpSeconds = 17 / 30;
export const staggerSeconds = 12 / 30;

/** The same movement, with something on the head that needs the room. */
function foldCrown({ keys, ...plan }: ClipPlan, angle: number): ClipPlan {
  return {
    ...plan,
    keys: keys.map(([at, sketch]) => [
      at,
      angle ? { ...sketch, crown: [-angle, 0] } : sketch,
    ]),
  };
}

/** Everything that decides how a figure looks at one moment. */
export interface Moment {
  action: Action;
  /** Since the action began. Below 0, a figure ducks before it jumps. */
  seconds: number;
  /** In meters per second */
  speed: number;
  /** Where it moves, compared to where it looks. At 0, both are the same. */
  course: number;
  /** How many times both feet took their turn. */
  turns: number;
  /** From 0, walking, to 1, running */
  haste: number;
  /** How long this jump lasts. */
  airSeconds: number;
  /** Since the feet touched the ground after a jump or a fall. */
  secondsSinceLanding: number;
  /** Leaves out what only moves for the atmosphere. */
  isCalm: boolean;
}

/** From this speed on, the legs walk, whatever the arms do. */
const walkAnyway = { from: 0.5, to: 2.5 };
const staggerLean = 0.42;
/** How far somebody leans into a turn who steers at full speed. */
const surfLean = { angle: 0.26, speed: 5 };
/** How hard it is to stand still on one leg. */
const wobble = { roll: 0.05, perSecond: 0.9 };
/** How much larger a breath makes the whole figure. */
const stretch = 0.012;

/** Everything one figure can do. The same moment always leads to the same pose. */
export class Animation {
  readonly stance: Pose;
  readonly #gait: Gait;
  readonly #sneaking: Gait;
  readonly #design: FigureDesign;
  readonly #clips: Record<
    | "habits"
    | "jump"
    | "stagger"
    | "shove"
    | "fall"
    | "cheer"
    | "sulk"
    | "surf"
    | "duck"
    | "shock"
    | "listen"
    | "stare"
    | "weep"
    | "push"
    | "brace"
    | "ready"
    | "carry"
    | "throwOn"
    | "haul"
    | "reach"
    | "saw"
    | "paddle"
    | "balance"
    | "heave"
    | "accuse"
    | "hoist"
    | "roll"
    | "doubleTake",
    Clip
  > &
    Record<keyof Brawl | keyof Riding | keyof Tugging | keyof Finale, Clip>;
  /** Legs that go on walking while the arms do something else. */
  readonly #walking = createPose();

  constructor(design: FigureDesign, stance: Pose) {
    const { temperament, size } = design;
    this.stance = stance;
    this.#design = design;
    const { walk, run, sneak } = temperament;
    this.#gait = new Gait(walk, run, size);
    this.#sneaking = new Gait(sneak, sneak, size);
    const createClip = (plan: ClipPlan) => new Clip(stance, plan);
    const createLoadedClip = (plan: ClipPlan) =>
      createClip(foldCrown(plan, design.crown.foldsBack ?? 0));
    this.#clips = {
      habits: createClip(temperament.habits),
      jump: createClip(temperament.jump),
      stagger: createClip(temperament.stagger),
      shove: createClip(temperament.shove),
      fall: createClip(temperament.fall),
      cheer: createClip(temperament.cheer),
      sulk: createClip(temperament.sulk),
      surf: createClip(temperament.surf),
      duck: createClip(temperament.duck),
      haul: createClip(temperament.haul),
      reach: createClip(temperament.reach),
      saw: createClip(temperament.saw),
      shock: createClip(shockClip),
      paddle: createClip(paddleClip),
      balance: createLoadedClip(balanceClip),
      guard: createClip(temperament.brawl.guard),
      block: createClip(temperament.brawl.block),
      feint: createClip(temperament.brawl.feint),
      ride: createClip(temperament.riding.ride),
      drive: createClip(temperament.riding.drive),
      row: createClip(temperament.riding.row),
      listen: createClip(listenClip),
      stare: createClip(stareClip),
      weep: createClip(weepClip),
      push: createClip(pushClip),
      brace: createClip(temperament.handling.brace),
      ready: createClip(temperament.handling.ready),
      carry: createClip(temperament.handling.carry),
      throwOn: createClip(temperament.handling.throwOn),
      tug: createClip(temperament.tugging.tug),
      heave: createClip(heaveClip),
      accuse: createClip(accuseClip),
      triumph: createClip(temperament.finale.triumph),
      pelted: createClip(temperament.finale.pelted),
      hoist: createLoadedClip(hoistClip),
      roll: createClip(temperament.roll),
      doubleTake: createClip(doubleTake),
    };
  }

  /** Decides how often the feet take their turn. */
  gaitOf(action: Action): Gait {
    return action === "SNEAK" ? this.#sneaking : this.#gait;
  }

  /** Writes the pose of this moment into `target`. */
  pose(target: Pose, moment: Moment): void {
    switch (moment.action) {
      case "STAND":
        this.#stand(target, moment);
        break;
      case "WALK":
      case "RUN":
        copyPose(target, this.stance);
        this.#gait.apply(target, moment.turns, moment.speed, moment.haste);
        break;
      case "JUMP":
        this.#jump(target, moment);
        return;
      case "STAGGER":
        this.#stagger(target, moment);
        return;
      case "SHOVE":
        this.#shove(target, moment);
        break;
      case "FALL":
        this.#clips.fall.sample(target, moment.seconds);
        return;
      case "SHOCK":
        this.#clips.shock.sample(target, moment.isCalm ? 0 : moment.seconds);
        return;
      case "PUSH":
        this.#repeat(target, this.#clips.push, moment);
        break;
      case "LISTEN":
        this.#repeat(target, this.#clips.listen, moment);
        break;
      case "STARE":
        this.#repeat(target, this.#clips.stare, moment);
        break;
      case "WEEP":
        this.#repeat(target, this.#clips.weep, moment);
        break;
      case "PADDLE":
        this.#repeat(target, this.#clips.paddle, moment);
        return;
      case "CHEER":
        this.#repeat(target, this.#clips.cheer, moment);
        break;
      case "SULK":
        this.#repeat(target, this.#clips.sulk, moment);
        break;
      case "SURF":
        this.#repeat(target, this.#clips.surf, moment);
        this.#leanIntoTurn(target, moment);
        break;
      case "RIDE":
        this.#repeat(target, this.#clips.ride, moment);
        return;
      case "DRIVE":
        this.#repeat(target, this.#clips.drive, moment);
        return;
      case "ROW":
        this.#clips.row.sample(target, moment.seconds);
        return;
      case "TUG":
        this.#repeat(target, this.#clips.tug, moment);
        break;
      case "DUCK":
        this.#clips.duck.sample(target, moment.seconds);
        return;
      case "GUARD":
        this.#repeat(target, this.#clips.guard, moment);
        break;
      case "BLOCK":
        this.#clips.block.sample(target, moment.seconds);
        break;
      case "FEINT":
        this.#clips.feint.sample(target, moment.seconds);
        break;
      case "REACH":
        this.#repeat(target, this.#clips.reach, moment);
        break;
      case "SAW":
        this.#clips.saw.sample(target, moment.seconds);
        return;
      case "HAUL":
        this.#clips.haul.sample(target, moment.seconds);
        if (!moment.isCalm) this.#breathe(target, moment.seconds);
        return;
      case "SNEAK":
        this.#sneak(target, moment);
        break;
      case "BALANCE":
        this.#repeat(target, this.#clips.balance, moment);
        this.#keepWalking(target, moment);
        break;
      case "BRACE":
        this.#repeat(target, this.#clips.brace, moment);
        break;
      case "READY":
        this.#repeat(target, this.#clips.ready, moment);
        break;
      case "CARRY":
        this.#repeat(target, this.#clips.carry, moment);
        this.#keepWalking(target, moment);
        break;
      case "THROW":
        this.#clips.throwOn.sample(target, moment.seconds);
        break;
      case "HEAVE":
        this.#heave(target, moment);
        break;
      case "ACCUSE":
        this.#repeat(target, this.#clips.accuse, moment);
        break;
      case "TRIUMPH":
        this.#finish(target, this.#clips.triumph, moment);
        break;
      case "PELTED":
        this.#finish(target, this.#clips.pelted, moment);
        break;
      case "ROLL":
        this.#clips.roll.sample(target, moment.seconds);
        break;
      case "DOUBLE_TAKE":
        this.#finish(target, this.#clips.doubleTake, moment);
        break;
      case "HOIST":
        this.#repeat(target, this.#clips.hoist, moment);
        this.#keepWalking(target, moment);
        break;
    }
    this.#land(target, moment.secondsSinceLanding);
  }

  #stand(target: Pose, { seconds, isCalm }: Moment): void {
    if (isCalm) return copyPose(target, this.stance);
    this.#clips.habits.sample(target, seconds);
    this.#breathe(target, seconds);
    const { bounce } = this.#design.temperament;
    if (!bounce) return;
    // Begins softly, so that everyone starts from the same stance.
    const strength = smoothstep(seconds, 0.1, 0.9);
    const angle = seconds * bounce.perSecond * Math.PI;
    const up = strength * Math.sin(angle) ** 2;
    const side = strength * Math.sin(angle / 2);
    target.trunk.up += bounce.height * (up - strength * 0.5);
    target.trunk.sideways += bounce.sway * side;
    target.trunk.roll += bounce.sway * 0.6 * side;
    target.leftLeg.pitch += up * 0.3;
    target.rightLeg.pitch += up * 0.3;
  }

  /**
   * Always takes whole steps, however slow. So whoever stops stays on one leg,
   * and has a hard time doing so.
   */
  #sneak(target: Pose, { turns, speed, seconds, isCalm }: Moment): void {
    const usualSpeed = this.#design.temperament.sneak.speed;
    copyPose(target, this.stance);
    this.#sneaking.apply(target, turns, usualSpeed, 1);
    target.expression = "STRAINED";
    if (isCalm) return;
    const stillness = 1 - clamp(speed / usualSpeed, 0, 1);
    const angle = seconds * wobble.perSecond * Math.PI * 2;
    const { trunk } = target;
    trunk.roll += stillness * wobble.roll * Math.sin(angle);
    trunk.chestRoll -= stillness * wobble.roll * 1.4 * Math.sin(angle - 0.8);
    trunk.crownRoll += stillness * wobble.roll * 2 * Math.sin(angle - 1.4);
    this.#breathe(target, seconds);
  }

  /** Walks slowly while the arms are full. */
  #heave(target: Pose, moment: Moment): void {
    this.#repeat(target, this.#clips.heave, moment);
    const walking = this.#walking;
    copyPose(walking, this.stance);
    this.#gait.apply(walking, moment.turns, moment.speed, moment.haste);
    mixLeg(target.leftLeg, target.leftLeg, walking.leftLeg, 1);
    mixLeg(target.rightLeg, target.rightLeg, walking.rightLeg, 1);
    target.trunk.up += walking.trunk.up;
    target.trunk.roll += walking.trunk.roll;
  }

  /** In calm times, a movement that never ends stops after one round. */
  #repeat(target: Pose, clip: Clip, { seconds, isCalm }: Moment): void {
    clip.sample(target, isCalm ? Math.min(seconds, clip.seconds) : seconds);
    if (!isCalm) this.#breathe(target, seconds);
  }

  /** Plays something once. In calm times, only its last pose is to be seen. */
  #finish(target: Pose, clip: Clip, { seconds, isCalm }: Moment): void {
    clip.sample(target, isCalm ? clip.seconds : seconds);
    if (!isCalm) this.#breathe(target, seconds);
  }

  #breathe({ trunk, leftArm, rightArm }: Pose, seconds: number): void {
    const { size, temperament } = this.#design;
    const { depth, seconds: duration } = temperament.breath;
    const angle = (seconds * Math.PI * 2) / duration;
    // The size shifts the rhythm, so that the gang does not breathe in step.
    trunk.breath -= stretch * Math.sin(angle + size * 40);
    const heave = depth * Math.sin(angle);
    trunk.chestPitch -= heave;
    leftArm.upperX += heave * 1.5;
    rightArm.upperX += heave * 1.5;
  }

  #jump(target: Pose, { seconds, airSeconds }: Moment): void {
    const flight = (seconds / airSeconds) * jumpSeconds;
    this.#clips.jump.sample(target, seconds < 0 ? seconds : flight);
    // Nobody throws the arms up for a small hop from one pad to the next.
    const effort = smoothstep(airSeconds, 0.2, jumpSeconds);
    mixArm(target.leftArm, this.stance.leftArm, target.leftArm, effort);
    mixArm(target.rightArm, this.stance.rightArm, target.rightArm, effort);
    target.trunk.pendulumPitch *= effort;
    target.trunk.pendulumRoll *= effort;
    if (effort < 0.9) target.expression = "CALM";
  }

  #stagger(target: Pose, { seconds, course }: Moment): void {
    this.#clips.stagger.sample(target, seconds);
    // The push hits the body, the feet are left behind and have to catch up.
    const tilt =
      staggerLean *
      smoothstep(seconds, -0.02, 0.09) *
      (1 - 0.8 * smoothstep(seconds, 0.14, staggerSeconds));
    const [forward, sideways] = [Math.cos(course), Math.sin(course)];
    target.trunk.pitch += tilt * forward;
    target.trunk.roll += tilt * sideways;
    target.trunk.forward += tilt * 0.35 * forward;
    target.trunk.sideways += tilt * 0.35 * sideways;
  }

  /** Whoever slides to one side leans there first. */
  #leanIntoTurn({ trunk }: Pose, { speed, course }: Moment): void {
    const lean = surfLean.angle * clamp(speed / surfLean.speed, 0, 1);
    trunk.pitch += lean * 0.5 * Math.cos(course);
    trunk.roll += lean * Math.sin(course);
    trunk.sideways -= lean * 0.3 * Math.sin(course);
  }

  #shove(target: Pose, moment: Moment): void {
    this.#clips.shove.sample(target, moment.seconds);
    this.#keepWalking(target, moment);
  }

  /** The arms do something else, but the legs still know where to go. */
  #keepWalking(target: Pose, { speed, turns, haste }: Moment): void {
    const { from, to } = walkAnyway;
    const share = smoothstep(speed, from, to);
    if (share === 0) return;
    const walking = this.#walking;
    this.#gait.apply(walking, turns, speed, haste);
    mixLeg(target.leftLeg, target.leftLeg, walking.leftLeg, share);
    mixLeg(target.rightLeg, target.rightLeg, walking.rightLeg, share);
    for (const key of ["up", "sideways", "forward"] as const) {
      target.trunk[key] = lerp(target.trunk[key], walking.trunk[key], share);
    }
  }

  /** The knees give way for a moment, whatever comes after the jump. */
  #land({ trunk, leftArm, rightArm }: Pose, seconds: number): void {
    const { landing } = this.#design.temperament;
    const share = seconds / landing.seconds;
    if (share > 12) return;
    const dip = share * Math.exp(1 - share);
    // The rest of what the curve never quite finishes
    const strength = dip * clamp((12 - share) / 4, 0, 1);
    trunk.up -= landing.depth * strength;
    trunk.swell += landing.squash * strength;
    trunk.chestPitch += landing.depth * 0.9 * strength;
    leftArm.upperX += strength * 0.35;
    rightArm.upperX += strength * 0.35;
    trunk.crownPitch += strength * 0.5 * Math.cos(share * 1.4);
  }
}
