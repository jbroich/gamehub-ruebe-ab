import { type Bone, Group, MathUtils, type SkinnedMesh, Vector3 } from "three";
import {
  findBeam,
  nightWatchman,
  watchAt,
  type WatchEvent,
} from "../../../shared/minigames/night-watchman.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { buildFigure } from "../figures/build-figure.ts";
import { Clip, type ClipPlan, type Sketch } from "../figures/clip.ts";
import { copyPose, createPose, mixPose } from "../figures/pose.ts";
import { Rig } from "../figures/rig.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addThing } from "../ink/parts.ts";
import type { Workshop } from "../minigame/minigame-scene.ts";
import { createBox, createCylinder } from "../shapes/geometries.ts";
import { celeriac, torchLength } from "./celeriac.ts";
import { chair, seatHeight } from "./measures.ts";
import { type Mood, moods, paintWatchmanFace } from "./watchman-face.ts";

/** Everything he does, he does sitting. */
const sitting = {
  leftFoot: [0.46, 0, 0.62, 0],
  rightFoot: [0.46, 0, 0.62, 0],
} as const satisfies Sketch;
const seat = -0.33;
const dangling = [
  [0.75, -0.8, 0.15],
  [0.05, -1, 0.1],
] as const;
const onBelly = [
  [0.7, -0.65, 0.4],
  [-0.75, -0.2, 0.75],
] as const;
/** The arm that holds the torch, before it is turned to where he looks. */
const aiming = [
  [0.3, -0.12, 1],
  [0.05, -0.12, 1],
] as const;

/** One breath, from one snore to the next one. */
export const snoreSeconds = 2.6;

const asleep: ClipPlan = {
  loopSeconds: snoreSeconds,
  keys: [
    [
      0,
      {
        ...sitting,
        hips: [0.02, seat, -0.12],
        tilt: [0.06, 0, 0.07],
        chest: [0.26, 0, 0.1],
        leftArm: onBelly,
        rightArm: dangling,
        crown: [0.55, 0.12],
        swell: -0.01,
      },
    ],
    [
      1.25,
      {
        ...sitting,
        hips: [0, seat + 0.02, -0.16],
        tilt: [-0.1, 0, 0.05],
        chest: [-0.1, 0, 0.08],
        leftArm: onBelly,
        rightArm: dangling,
        crown: [0.35, 0.1],
        swell: 0.055,
      },
    ],
    [
      1.5,
      {
        ...sitting,
        hips: [0, seat + 0.01, -0.16],
        tilt: [-0.08, 0, 0.05],
        chest: [-0.06, 0, 0.08],
        leftArm: onBelly,
        rightArm: dangling,
        crown: [0.42, 0.1],
        swell: 0.05,
      },
    ],
  ],
};

/** A grunt, a twitch, and one eye opens. */
const stirring: ClipPlan = {
  loopSeconds: 0.42,
  keys: [
    [
      0,
      {
        ...sitting,
        hips: [0, seat + 0.06, -0.08],
        tilt: [0, 0.16, -0.05],
        chest: [-0.05, 0.12, -0.08],
        leftArm: [
          [0.85, -0.35, 0.35],
          [-0.35, 0.45, 0.8],
        ],
        rightArm: [
          [0.85, -0.55, 0.35],
          [0.2, -0.75, 0.6],
        ],
        crown: [0.1, -0.12],
      },
    ],
    [
      0.21,
      {
        ...sitting,
        hips: [0, seat + 0.03, -0.1],
        tilt: [0.03, 0.05, 0.06],
        chest: [0.02, -0.06, 0.08],
        leftArm: [
          [0.85, -0.45, 0.35],
          [-0.35, 0.35, 0.85],
        ],
        rightArm: [
          [0.85, -0.6, 0.3],
          [0.15, -0.85, 0.45],
        ],
        crown: [0.25, 0.1],
      },
    ],
  ],
};

/** Leans into the light, wide awake. */
const watching: ClipPlan = {
  loopSeconds: 1.2,
  keys: [
    [
      0,
      {
        ...sitting,
        hips: [0, seat + 0.05, 0.05],
        tilt: [0.04, 0, 0],
        chest: [-0.06, 0, 0],
        leftArm: [
          [0.85, -0.5, 0.35],
          [-0.25, -0.75, 0.6],
        ],
        rightArm: aiming,
        crown: [-0.3, 0],
      },
    ],
    [
      0.6,
      {
        ...sitting,
        hips: [0, seat + 0.07, 0.07],
        tilt: [0.06, 0, 0.02],
        chest: [-0.06, 0, -0.02],
        leftArm: [
          [0.85, -0.48, 0.38],
          [-0.25, -0.7, 0.65],
        ],
        rightArm: aiming,
        crown: [-0.36, 0],
      },
    ],
  ],
};

/** Bounces on his chair and shakes his fist. */
const shouting: ClipPlan = {
  loopSeconds: 0.3,
  keys: [
    [
      0,
      {
        ...sitting,
        hips: [0, seat + 0.14, 0.12],
        tilt: [0.08, 0, 0],
        chest: [-0.05, 0, 0],
        leftArm: [
          [0.75, 0.35, 0.55],
          [0.1, 0.95, 0.35],
        ],
        rightArm: aiming,
        crown: [-0.35, 0.05],
      },
    ],
    [
      0.15,
      {
        ...sitting,
        hips: [0, seat + 0.08, 0.1],
        tilt: [0.05, 0, 0],
        chest: [-0.02, 0, 0],
        leftArm: [
          [0.8, 0.2, 0.6],
          [0.05, 0.75, 0.75],
        ],
        rightArm: aiming,
        crown: [-0.2, -0.05],
      },
    ],
  ],
};

/** While he sleeps, he looks at whoever looks at the picture. */
const sleepingHeading = 0.32;
/** Awake, he only turns his face so far to the camera. */
const turnToCamera = 0.75;
const turnRate = 15;
const blendSeconds = 0.13;
/** He keeps shouting for as long as he glares. */
const shoutSeconds = nightWatchman.glare / stepsPerSecond;

const up = new Vector3(0, 1, 0);
const aim = new Vector3();

/** The night watchman on his swivel chair. */
export class Watchman {
  readonly object = new Group();
  readonly #rig = new Rig(celeriac);
  readonly #showMood: (mood: Mood) => void;
  readonly #clips: Readonly<Record<Mood, Clip>>;
  readonly #pose = createPose();
  readonly #next = createPose();
  readonly #before = createPose();
  readonly #turntable = new Group();
  readonly #hand: Bone;
  #mood: Mood = "ASLEEP";
  #secondsInMood = 0;
  #heading = sleepingHeading;

  constructor({ baker, materials }: Workshop) {
    const batches = baker.bake(buildFigure(celeriac));
    const surface = materials.createJointedGroup(batches, this.#rig.skeleton);
    const faceBatch = batches.findIndex(({ isDecal }) => isDecal);
    const [first, face] = [batches[faceBatch], surface.children[faceBatch]];
    if (!first || !face) throw new Error("The watchman has no face");
    const faces = new Map(
      moods.map((mood) => {
        const paint = { ...first.paint, drawing: paintWatchmanFace(mood) };
        return [mood, materials.materialFor({ ...first, paint })];
      }),
    );
    for (const mesh of surface.children) mesh.frustumCulled = false;
    this.#showMood = (mood) => {
      const material = faces.get(mood);
      if (material) (face as SkinnedMesh).material = material;
    };
    this.#showMood(this.#mood);
    const { stance } = this.#rig;
    this.#clips = {
      ASLEEP: new Clip(stance, asleep),
      DAZED: new Clip(stance, stirring),
      ALERT: new Clip(stance, watching),
      FURIOUS: new Clip(stance, shouting),
    };
    this.#hand = this.#rig.jointOf("rightHand");
    this.#turntable.add(
      materials.createGroup(baker.bake(buildSeat())),
      this.#rig.root,
      surface,
    );
    this.object.add(
      materials.createGroup(baker.bake(buildFoot())),
      this.#turntable,
    );
    this.object.position.set(chair.x, 0, chair.z);
  }

  /** What he is up to, for everything that flies around his head. */
  get mood(): Mood {
    return this.#mood;
  }

  get secondsInMood(): number {
    return this.#secondsInMood;
  }

  /**
   * @param caughtAt When he saw somebody move, if he ever did.
   */
  advance(
    watch: readonly WatchEvent[],
    seenStep: number,
    caughtAt: number,
    seconds: number,
    isCalm: boolean,
  ): void {
    const event = watchAt(watch, seenStep);
    const sinceCatch = (seenStep - caughtAt) / stepsPerSecond;
    const isShouting =
      event.state === "WATCHING" &&
      sinceCatch >= 0 &&
      sinceCatch < shoutSeconds;
    const mood = isShouting
      ? "FURIOUS"
      : ({ ASLEEP: "ASLEEP", STIRRING: "DAZED", WATCHING: "ALERT" } as const)[
          event.state
        ];
    this.#secondsInMood += seconds;
    if (mood !== this.#mood) {
      this.#mood = mood;
      this.#secondsInMood = 0;
      copyPose(this.#before, this.#pose);
      this.#showMood(mood);
    }
    const beam =
      event.state === "WATCHING"
        ? (findBeam(watch, seenStep) ?? event.angle)
        : undefined;
    const lookingHeading =
      beam === undefined ? 0 : Math.atan2(-Math.cos(beam), Math.sin(beam));
    const goal =
      beam === undefined ? sleepingHeading : lookingHeading + turnToCamera;
    this.#heading +=
      (goal - this.#heading) * (1 - Math.exp(-turnRate * seconds));
    this.#turntable.rotation.y = this.#heading;

    const clip = this.#clips[mood];
    const time = isCalm && mood === "ASLEEP" ? 0 : this.#secondsInMood;
    clip.sample(this.#next, time);
    if (beam !== undefined) this.#aimTorch(lookingHeading - this.#heading);
    const share = MathUtils.smoothstep(this.#secondsInMood, 0, blendSeconds);
    mixPose(this.#pose, this.#before, this.#next, share);
    this.#rig.apply(this.#pose);
  }

  /** His arm points along the light, however far his chair has turned. */
  #aimTorch(turn: number): void {
    const { rightArm } = this.#next;
    aim.set(rightArm.upperX, rightArm.upperY, rightArm.upperZ);
    aim.applyAxisAngle(up, turn);
    [rightArm.upperX, rightArm.upperY, rightArm.upperZ] = aim.toArray();
    aim.set(rightArm.lowerX, rightArm.lowerY, rightArm.lowerZ);
    aim.applyAxisAngle(up, turn);
    [rightArm.lowerX, rightArm.lowerY, rightArm.lowerZ] = aim.toArray();
  }

  /** Where the light comes out of the torch, in the scene. */
  findGlass(target: Vector3): Vector3 {
    this.object.updateMatrixWorld(true);
    const { size } = celeriac.fist;
    target.set(0, -torchLength / size, 0.05).multiplyScalar(size);
    return this.#hand.localToWorld(target);
  }

  /** Where his head is, in the scene. */
  findHead(target: Vector3): Vector3 {
    this.object.updateMatrixWorld(true);
    return this.#rig.jointOf("crown").getWorldPosition(target);
  }
}

const upholstery = "#9c3a2c";

/** Turns with him. Somebody has patched it with tape, more than once. */
function buildSeat(): Group {
  const plan = new Group();
  const seatThing = addThing(plan);
  const leather = cel(upholstery);
  const cushion = createBox(1.35, 0.2, 1.2, 0.08);
  addPart(seatThing, cushion, leather, [0, seatHeight - 0.1, 0]);
  const back = createBox(1.25, 1.05, 0.2, 0.09);
  addPart(seatThing, back, leather, [0, 1.42, -0.92]).rotation.x = -0.12;
  const tape = createBox(0.5, 0.1, 0.23, 0.01);
  for (const [y, turn] of [
    [1.6, 0.5],
    [1.52, -0.4],
  ] as const) {
    const strip = addPart(seatThing, tape, cel(palette.bone), [0.25, y, -0.93]);
    strip.rotation.set(-0.12, 0, turn);
  }
  const iron = cel(palette.iron);
  const brace = createBox(0.16, 0.6, 0.1, 0.02);
  addPart(seatThing, brace, iron, [0, 0.8, -0.82]).rotation.x = -0.3;
  addPart(seatThing, createCylinder(0.07, 0.07, 0.4, 12), iron, [0, 0.36, 0]);
  return plan;
}

function buildFoot(): Group {
  const plan = new Group();
  const foot = addThing(plan);
  const iron = cel(palette.iron);
  addPart(foot, createCylinder(0.1, 0.13, 0.2, 14), iron, [0, 0.16, 0]);
  for (let leg = 0; leg < 5; leg++) {
    const angle = (leg / 5) * Math.PI * 2 + 0.3;
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    const bar = createBox(0.12, 0.09, 0.6, 0.02);
    addPart(foot, bar, iron, [x * 0.33, 0.13, z * 0.33]).rotation.y = angle;
    const wheel = createCylinder(0.07, 0.07, 0.07, 12);
    const part = addPart(foot, wheel, cel(palette.rubber), [
      x * 0.62,
      0.07,
      z * 0.62,
    ]);
    part.rotation.set(0, angle, Math.PI / 2);
  }
  return plan;
}
