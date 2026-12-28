import { type Bone, MathUtils, Matrix4, type Object3D, Vector3 } from "three";
import type { Baker } from "../ink/baker.ts";
import type { InkMaterials } from "../ink/ink-materials.ts";
import type { Position } from "../ink/parts.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import {
  armLengths,
  buildHost,
  type Hand,
  type HostJoints,
  hands,
  seatHeight,
  shoulder,
  soilHeight,
} from "./build-host.ts";
import { type HostFace, hostFaces } from "./host-face.ts";

/** She stays where she is, so a handful of them is enough. */
export const hostPoses = [
  "TALK",
  "LAUGH",
  "POINT",
  "BORED",
  "SHOCKED",
] as const;
export type HostPose = (typeof hostPoses)[number];

/** Directions, seen from the front: x to the right, z towards the audience. */
type Arm = readonly [upper: Position, lower: Position];

interface Stance {
  readonly leftArm: Arm;
  readonly rightArm: Arm;
  /** Where the megaphone points. */
  readonly aim: Position;
  readonly hand: Hand;
  readonly face: HostFace;
  /** To the front, and to the right. */
  readonly lean: readonly [forward: number, sideways: number];
  readonly turn: number;
}

const stances: Readonly<Record<HostPose, Stance>> = {
  TALK: {
    leftArm: [
      [-0.75, -0.7, 0.15],
      [0.55, -0.75, 0.35],
    ],
    rightArm: [
      [0.45, -0.85, 0.25],
      [-0.05, 0.05, 1],
    ],
    aim: [0.85, 0.28, 0.55],
    hand: "FIST",
    face: "SHOUTING",
    lean: [0.07, -0.04],
    turn: 0,
  },
  LAUGH: {
    leftArm: [
      [-0.8, -0.55, 0.3],
      [0.95, -0.25, 0.55],
    ],
    rightArm: [
      [0.75, -0.65, 0.1],
      [0.75, 0.35, 0.5],
    ],
    aim: [0.75, 0.6, 0.35],
    hand: "OPEN",
    face: "LAUGHING",
    lean: [-0.2, 0.06],
    turn: 0.05,
  },
  POINT: {
    leftArm: [
      [-0.95, 0.1, 0.3],
      [-0.95, 0.2, 0.4],
    ],
    rightArm: [
      [0.45, -0.85, 0.25],
      [-0.05, 0.1, 1],
    ],
    aim: [0.8, 0.35, 0.6],
    hand: "POINTING",
    face: "SHOUTING",
    lean: [0.1, 0.1],
    turn: -0.25,
  },
  BORED: {
    leftArm: [
      [-0.6, -0.65, 0.5],
      [0.55, 0.72, 0.35],
    ],
    rightArm: [
      [0.6, -0.75, 0.15],
      [0.25, 0.8, 0.35],
    ],
    // Over her shoulder
    aim: [0.5, 0.75, -0.4],
    hand: "FIST",
    face: "BORED",
    lean: [0.03, 0.13],
    turn: 0.1,
  },
  SHOCKED: {
    leftArm: [
      [-0.9, 0.1, 0.2],
      [0.1, 0.95, 0.25],
    ],
    rightArm: [
      [0.9, -0.15, 0.2],
      [0.35, 0.85, 0.2],
    ],
    aim: [0.8, 0.5, 0.3],
    hand: "OPEN",
    face: "SHOCKED",
    lean: [-0.15, 0],
    turn: 0,
  },
};

const { damp } = MathUtils;
/** How quickly she gets from one pose to the next. */
const pace = 13;
/** In opened mouths per second, unless something else says when. */
const flapsPerSecond = 7;
const down = new Vector3(0, -1, 0);
const up = new Vector3(0, 1, 0);

/** Everything that moves softly, in one list of numbers. */
function flatten(stance: Stance): number[] {
  const { leftArm, rightArm, aim, lean, turn } = stance;
  return [...leftArm, ...rightArm, aim, [...lean, turn]].flat();
}

/**
 * Kresse, a tray of cress with a megaphone. She does not play, she only talks.
 * She has no clock and no opinion: whoever shows her says what she does.
 */
export class Host {
  /** Belongs into the scene. Its origin is on the ground below her stool. */
  readonly object: Object3D;
  /** Where the picture of her ends at the top, in meters. */
  static readonly height = seatHeight + soilHeight + 0.95;

  readonly #joints: HostJoints;
  #pose: HostPose = "BORED";
  #isTalking = false;
  #seconds = 0;
  #since = 0;
  readonly #now: number[];
  readonly #direction = new Vector3();
  readonly #matrix = new Matrix4();

  constructor(baker: Baker, materials: InkMaterials) {
    const pieces = new Pieces();
    this.#joints = buildHost(pieces);
    pieces.bake(baker, materials);
    this.object = pieces.object;
    this.#now = flatten(stances[this.#pose]);
    this.#apply(true);
  }

  /** For wherever something else covers it. */
  hideStool(): void {
    hidePiece(this.#joints.stool);
  }

  /** @param isTalking Whether her mouth moves. */
  perform(pose: HostPose, isTalking: boolean): void {
    if (pose !== this.#pose) this.#since = 0;
    this.#pose = pose;
    this.#isTalking = isTalking;
  }

  /** Lets time pass. Whoever wants a calm picture sees her without any moves. */
  advance(seconds: number, isCalm: boolean): void {
    this.#seconds += seconds;
    this.#since += seconds;
    const goal = flatten(stances[this.#pose]);
    goal.forEach((value, index) => {
      const before = this.#now[index] ?? value;
      this.#now[index] = isCalm ? value : damp(before, value, pace, seconds);
    });
    this.#apply(isCalm);
  }

  #apply(isCalm: boolean): void {
    const joints = this.#joints;
    const now = this.#now;
    const time = isCalm ? 0 : this.#seconds;
    const [forward = 0, sideways = 0, turn = 0] = now.slice(15);
    const { shake, nod } = this.#findTwitch(time);

    joints.body.position.set(0, seatHeight + shake, 0);
    joints.body.rotation.set(forward + nod, turn, -sideways + nod * 0.4, "YXZ");
    joints.hair.forEach((tuft, index) => {
      tuft.position.set((index - 1) * 0.45, soilHeight, 0);
      // Comes later than the rest of her, as hair does.
      const wave = Math.sin(time * 2.1 + index * 1.7) * 0.035;
      tuft.rotation.set(-forward * 0.5 - nod * 1.6, 0, wave + sideways * 0.6);
    });
    this.#placeArm(joints.leftUpperArm, joints.leftForearm, -1, 0);
    this.#placeArm(joints.rightUpperArm, joints.rightForearm, 1, 6);

    const { hand } = stances[this.#pose];
    for (const kind of hands) {
      const joint = joints.hands[kind];
      joint.position.copy(joints.leftForearm.position);
      joint.quaternion.copy(joints.leftForearm.quaternion);
      joint.scale.setScalar(kind === hand ? 1 : 0);
    }
    this.#placeMegaphone(joints.megaphone, joints.rightForearm);

    const face = this.#findFace(isCalm);
    for (const other of hostFaces) {
      if (other === face) joints.faces[other].scale.setScalar(1);
      else hidePiece(joints.faces[other]);
    }
  }

  /** Small movements that say that somebody is alive. */
  #findTwitch(time: number): { shake: number; nod: number } {
    if (time === 0) return { shake: 0, nod: 0 };
    if (this.#pose === "LAUGH") {
      const laugh = Math.abs(Math.sin(time * 11));
      return { shake: laugh * 0.05, nod: -laugh * 0.05 };
    }
    if (this.#pose === "SHOCKED") {
      const jump = Math.exp(-this.#since * 5) * Math.sin(this.#since * 12);
      return { shake: Math.max(0, jump) * 0.3, nod: -jump * 0.1 };
    }
    if (this.#isTalking) {
      return { shake: 0, nod: Math.sin(time * flapsPerSecond * 2) * 0.025 };
    }
    return { shake: 0, nod: Math.sin(time * 1.6) * 0.012 };
  }

  #findFace(isCalm: boolean): HostFace {
    const { face } = stances[this.#pose];
    if (face !== "SHOUTING") return face;
    if (!this.#isTalking) return "MUTTERING";
    if (isCalm) return face;
    // Not as regular as a machine
    const flap =
      Math.sin(this.#seconds * flapsPerSecond * 2 * Math.PI) +
      0.6 * Math.sin(this.#seconds * 17);
    return flap > -0.2 ? face : "MUTTERING";
  }

  #placeArm(upperArm: Bone, forearm: Bone, side: -1 | 1, first: number): void {
    const direction = this.#direction;
    direction.fromArray(this.#now, first).normalize();
    upperArm.position.set(side * shoulder.x, shoulder.y, shoulder.z);
    upperArm.quaternion.setFromUnitVectors(down, direction);
    forearm.position
      .copy(upperArm.position)
      .addScaledVector(direction, armLengths[0]);
    direction.fromArray(this.#now, first + 3).normalize();
    forearm.quaternion.setFromUnitVectors(down, direction);
  }

  #placeMegaphone(megaphone: Bone, forearm: Bone): void {
    const direction = this.#direction;
    direction.fromArray(this.#now, 9).normalize();
    megaphone.position
      .copy(forearm.position)
      .addScaledVector(direction, armLengths[1] + 0.1);
    // Matrices look along -z, the horn is built along z.
    direction.fromArray(this.#now, 12).normalize();
    this.#matrix.lookAt(direction, new Vector3(), up);
    megaphone.quaternion.setFromRotationMatrix(this.#matrix);
  }
}
