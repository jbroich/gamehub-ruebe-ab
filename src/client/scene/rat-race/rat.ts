import { type Bone, type Group, MathUtils, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addRod } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCylinder,
  createDisc,
  createTube,
} from "../shapes/geometries.ts";

/** How a rat looks. All of them are equally fast. */
interface Fur {
  readonly back: string;
  readonly face: string;
  readonly skin: string;
}

const furs: readonly Fur[] = [
  { back: "#7d6a5c", face: "#927d6c", skin: "#d98f86" },
  { back: "#57505f", face: "#6b6374", skin: "#c97f84" },
  { back: "#94784c", face: "#ab8d5c", skin: "#e09a80" },
  { back: "#a39a8c", face: "#b8afa0", skin: "#e2a097" },
  { back: "#6c4a3a", face: "#825c48", skin: "#d08a78" },
  { back: "#46424f", face: "#5a5564", skin: "#bd7f86" },
];

/** Everything about a rat that changes from one frame to the next. */
export interface RatMood {
  /** How many meters it has run. Its legs follow from that. */
  readonly way: number;
  /** In meters per second. */
  readonly speed: number;
  readonly isInAir: boolean;
  /** From 0 to 1. */
  readonly appetite: number;
  readonly madness: number;
  /** From 0 to 1, how far it snaps at somebody. */
  readonly bite: number;
  /** From 0 to 1, how badly it just hit something. */
  readonly daze: number;
  /** Counts evenly, for everything that never stops. */
  readonly beat: number;
}

/** Between two jumps of a gallop. */
const strideLength = 1.9;
/** Of the back, where somebody can sit. */
export const saddle = { height: 0.93, back: -0.16 } as const;

const { sin, abs, PI } = Math;

/** A fat sewer rat. It looks to the south and stands on the ground. */
export class Rat {
  /** Moves the whole animal. */
  readonly body: Bone;
  readonly #head: Bone;
  readonly #jaw: Bone;
  readonly #tail: readonly Bone[];
  readonly #legs: readonly Bone[];
  readonly #eyes: Bone;

  /** @param blanket The color of whoever sits on it. */
  constructor(pieces: Pieces, number: number, blanket: string) {
    const fur = furs[number % furs.length] as Fur;
    const [body, head, jaw, eyes, ...others] = pieces.addLinked([
      (part) => buildBody(part, fur, blanket),
      (part) => buildHead(part, fur),
      (part) => buildJaw(part, fur),
      buildEyes,
      ...[0, 1, 2].map(
        (segment) => (part: Group) => buildTail(part, segment, fur),
      ),
      ...[0, 1, 2, 3].map((leg) => (part: Group) => buildLeg(part, leg, fur)),
    ]) as [Bone, Bone, Bone, Bone, ...Bone[]];
    this.body = body;
    this.#head = head;
    this.#jaw = jaw;
    this.#eyes = eyes;
    this.#tail = others.slice(0, 3);
    this.#legs = others.slice(3);
    const [root, middle, tip] = this.#tail as [Bone, Bone, Bone];
    body.add(head, root, ...this.#legs);
    head.add(jaw, eyes);
    root.add(middle);
    middle.add(tip);
    root.position.set(0, 0.52, -0.66);
    middle.position.z = tip.position.z = -tailLength;
    jaw.position.set(0, -0.1, 0.16);
    this.#legs.forEach((leg, index) => leg.position.set(...hipOf(index)));
  }

  /** @returns by how much the back went up. */
  show(mood: RatMood): number {
    const { way, speed, isInAir, appetite, madness, bite, daze, beat } = mood;
    const haste = MathUtils.smoothstep(speed, 0.3, 4);
    const phase = (way / strideLength) * 2 * PI;
    const breath = sin(beat * 5) * (1 - haste);
    const bounce = isInAir ? 0 : haste * 0.07 * abs(sin(phase / 2));
    this.body.position.y = bounce + 0.01 * breath;
    this.body.rotation.x = isInAir ? 0 : haste * 0.1 * sin(phase);
    this.body.rotation.z =
      daze * 0.35 * sin(beat * 26) + madness * 0.09 * sin(beat * 47);
    this.#head.position.set(0, 0.62 - appetite * 0.2, 0.5 + bite * 0.28);
    this.#head.rotation.set(
      -0.05 +
        appetite * (0.85 + 0.16 * sin(beat * 22)) +
        haste * 0.12 * sin(phase + 1) -
        madness * 0.35 -
        bite * 0.2 +
        0.05 * breath,
      madness * 0.4 * sin(beat * 19) + (1 - haste) * 0.18 * sin(beat * 1.3),
      daze * 0.4 * sin(beat * 13),
    );
    this.#jaw.rotation.x =
      0.1 +
      bite * 0.85 +
      madness * (0.55 + 0.2 * sin(beat * 30)) +
      appetite * 0.35 * (1 + sin(beat * 22));
    this.#eyes.scale.setScalar(1 + madness * 0.75 + bite * 0.25);
    this.#tail.forEach((segment, index) => {
      const wave = sin(phase * 0.5 - index * 0.9 + beat * 2);
      segment.rotation.x =
        (index === 0 ? 0.12 : 0.1) + madness * 0.55 + (isInAir ? 0.2 : 0);
      segment.rotation.y = wave * (0.2 + 0.18 * (1 - haste));
    });
    this.#legs.forEach((leg, index) => {
      const isFront = index < 2;
      const shift = (isFront ? 0 : PI * 0.85) + (index % 2) * 0.5;
      const running = sin(phase + shift) * 0.95 * haste;
      const flying = isFront ? -1.05 : 1.05;
      leg.rotation.x = isInAir ? flying : running;
    });
    return bounce;
  }
}

function hipOf(leg: number): [x: number, y: number, z: number] {
  const side = leg % 2 === 0 ? -1 : 1;
  return leg < 2 ? [side * 0.27, 0.34, 0.36] : [side * 0.32, 0.38, -0.36];
}

function buildBody(part: Group, fur: Fur, blanket: string): void {
  const back = cel(fur.back);
  const rump = addPart(part, createBall(0.46, 26, 18), back, [0, 0.52, -0.24]);
  rump.scale.set(1, 0.92, 1.12);
  const chest = addPart(part, createBall(0.38, 24, 16), back, [0, 0.54, 0.24]);
  chest.scale.set(0.98, 0.94, 1.15);
  // Nobody down there has a hairdresser.
  for (const [x, y, z, lean] of [
    [0, 0.93, 0.36, -0.7],
    [0.09, 0.9, 0.44, -0.6],
    [-0.1, 0.91, 0.42, -0.8],
    [0.02, 0.86, -0.6, -1.3],
    [0.14, 0.83, -0.56, -1.2],
    [-0.13, 0.84, -0.58, -1.4],
  ] as const) {
    const tuft = createCylinder(0, 0.06, 0.2, 5);
    addPart(part, tuft, back, [x, y, z]).rotation.x = lean;
  }
  const cloth = createCylinder(0.475, 0.475, 0.46, 26);
  const saddlecloth = addPart(part, cloth, cel(blanket), [0, 0.535, -0.12]);
  saddlecloth.rotation.x = PI / 2;
  saddlecloth.scale.set(0.985, 1, 0.94);
  const hem = createCylinder(0.485, 0.485, 0.06, 26);
  for (const z of [-0.34, 0.1]) {
    const edge = addPart(part, hem, cel(palette.bone), [0, 0.535, z]);
    edge.rotation.x = PI / 2;
    edge.scale.set(0.985, 1, 0.94);
  }
  // A bald patch from an old fight.
  const patch = addDecal(
    part,
    createDisc(0.09, 9),
    flat(fur.skin),
    [0.36, 0.66, 0.4],
  );
  patch.rotation.set(-0.5, 1.05, 0);
}

function buildHead(part: Group, fur: Fur): void {
  const face = cel(fur.face);
  const skull = addPart(part, createBall(0.27, 22, 16), face, [0, 0.02, 0.08]);
  skull.scale.set(1, 0.92, 1.1);
  const snout = createCylinder(0.085, 0.215, 0.36, 18);
  addPart(part, snout, face, [0, -0.02, 0.38]).rotation.x = PI / 2 + 0.08;
  const skin = cel(fur.skin);
  addPart(part, createBall(0.075, 12, 9), skin, [0, 0, 0.57]);
  for (const side of [-1, 1]) {
    const ear = createCylinder(0.15, 0.13, 0.05, 16);
    const outside = addPart(part, ear, cel(fur.back), [side * 0.24, 0.24, 0]);
    outside.rotation.set(PI / 2 - 0.25, 0, -side * 0.45);
    const inside = createCylinder(0.1, 0.09, 0.055, 14);
    const flesh = addPart(part, inside, skin, [side * 0.243, 0.243, 0.012]);
    flesh.rotation.copy(outside.rotation);
    // Heavy brows, like everybody in this district.
    const brow = createBox(0.19, 0.055, 0.09, 0.02);
    addPart(part, brow, cel(fur.back), [side * 0.13, 0.19, 0.27]).rotation.set(
      0.5,
      -side * 0.35,
      -side * 0.42,
    );
    // One of the teeth is made of gold.
    const tooth = createBlock(0.055, 0.15, 0.03);
    addPart(part, tooth, cel(side < 0 ? palette.bone : palette.acid), [
      side * 0.032,
      -0.12,
      0.53,
    ]);
    for (const lift of [-0.12, 0.06]) {
      const root = new Vector3(side * 0.09, -0.03, 0.47);
      const tip = new Vector3(side * 0.36, -0.03 + lift, 0.38);
      addRod(part, root, tip, [0.012, 0.006], cel(palette.ink));
    }
  }
}

function buildJaw(part: Group, fur: Fur): void {
  const chin = createBox(0.17, 0.07, 0.3, 0.03);
  addPart(part, chin, cel(fur.face), [0, -0.05, 0.16]);
  const tongue = createBlock(0.09, 0.02, 0.24);
  addPart(part, tongue, cel(palette.rust), [0, -0.008, 0.17]);
}

function buildEyes(part: Group): void {
  for (const side of [-1, 1]) {
    const place = [side * 0.145, 0.115, 0.29] as const;
    addPart(part, createBall(0.066, 14, 10), flat(palette.acid), place);
    const pupil = createBall(0.032, 10, 8);
    addPart(part, pupil, flat(palette.ink), [
      place[0] + side * 0.018,
      place[1] + 0.006,
      place[2] + 0.052,
    ]);
  }
}

const tailLength = 0.36;

function buildTail(part: Group, segment: number, fur: Fur): void {
  const thick = [0.075, 0.055, 0.036, 0.012];
  const [from = 0, to = 0] = [thick[segment], thick[segment + 1]];
  const start = new Vector3(0, 0, 0.02);
  addRod(
    part,
    start,
    new Vector3(0, 0, -tailLength - 0.01),
    [from, to],
    cel(fur.skin),
  );
  const joint = createBall(from * 1.02, 10, 8);
  addPart(part, joint, cel(fur.skin));
}

function buildLeg(part: Group, leg: number, fur: Fur): void {
  const isFront = leg < 2;
  const thigh = createBall(isFront ? 0.13 : 0.19, 16, 12);
  const upper = addPart(part, thigh, cel(fur.back), [0, -0.04, 0]);
  upper.scale.set(0.75, 1.15, 1.1);
  const length = isFront ? 0.34 : 0.38;
  const shin = createTube(
    [
      new Vector3(0, -0.08, 0),
      new Vector3(0, -length * 0.6, isFront ? -0.04 : -0.1),
      new Vector3(0, -length + 0.03, isFront ? 0.02 : 0),
    ],
    { radius: 0.05, segments: 8, sides: 8 },
  );
  addPart(part, shin, cel(fur.skin));
  const foot = createBox(0.14, 0.055, isFront ? 0.2 : 0.3, 0.02);
  addPart(part, foot, cel(fur.skin), [0, -length + 0.03, 0.08]);
}
