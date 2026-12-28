import { type Bone, type BufferGeometry, type Group, Vector3 } from "three";
import {
  addFingers,
  addForearm,
  addPalm,
  addUpperArm,
  type FistLook,
  type LimbRadii,
} from "../figures/limbs.ts";
import { cel, flat, type Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addGroup, addPart, addRod, Part } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCapsule,
  createCylinder,
  createPlank,
  createPanel,
  createRing,
  createSlab,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { writeStencil } from "../shapes/stencil.ts";
import {
  faceStretch,
  hostFaces,
  type HostFace,
  paintHostFace,
} from "./host-face.ts";

// Kresse as she is built. Every part is relative to its joint, and all joints
// besides the stool and the tray belong to the tray.

/** Above the ground, where the tray stands on its stool. */
export const seatHeight = 0.92;
/** Of the tray itself, without the cells below it. */
const tray = { height: 0.98, bottomWidth: 1.18, topWidth: 1.4, depth: 0.62 };
const cellHeight = 0.24;
/** From the seat to the soil. The hair grows from there. */
export const soilHeight = cellHeight + tray.height;
export const shoulder = { x: 0.68, y: cellHeight + 0.5, z: 0.06 };
export const armLengths = [0.46, 0.42] as const;

const plasticColor = "#a9bdb6";
const rimColor = "#8ea59f";
const stemColor = "#c3cf84";
const leafColors = ["#8fc22f", "#a8d43c", "#6fa324", "#c0de55"];
const armRadii: LimbRadii = [0.085, 0.075, 0.062];
const usualStrokes = 0.5;

/** What her free hand does. The other one never lets go of the megaphone. */
export const hands = ["FIST", "OPEN", "POINTING"] as const;
export type Hand = (typeof hands)[number];

export interface HostJoints {
  readonly stool: Bone;
  readonly body: Bone;
  /** Three tufts, from the left to the right. */
  readonly hair: readonly Bone[];
  readonly leftUpperArm: Bone;
  readonly leftForearm: Bone;
  readonly rightUpperArm: Bone;
  readonly rightForearm: Bone;
  readonly megaphone: Bone;
  /** Only one of each is visible at a time. */
  readonly hands: Readonly<Record<Hand, Bone>>;
  readonly faces: Readonly<Record<HostFace, Bone>>;
}

export function buildHost(pieces: Pieces): HostJoints {
  const tufts = growTufts();
  const [stool, body, ...rest] = pieces.addLinked([
    (part) => finish(part, buildStool),
    (part) => finish(part, buildTray),
    ...tufts.map((tuft) => (part: Group) => finish(part, tuft)),
    (part) => finish(part, buildUpperArm),
    (part) => finish(part, buildForearm),
    (part) => finish(part, buildUpperArm),
    (part) =>
      finish(part, (arm) => {
        buildForearm(arm);
        addHandAtEnd(arm, "FIST");
      }),
    (part) => finish(part, buildMegaphone),
    ...hands.map(
      (hand) => (part: Group) => finish(part, (arm) => addHandAtEnd(arm, hand)),
    ),
    ...hostFaces.map(
      (face) => (part: Group) => addFace(part, paintHostFace(face)),
    ),
  ]);
  if (!stool || !body) throw new Error("The host has no joints");
  for (const joint of rest) body.add(joint);
  const take = (count: number) => rest.splice(0, count);
  const hair = take(tufts.length);
  const [leftUpperArm, leftForearm, rightUpperArm, rightForearm, megaphone] =
    take(5) as [Bone, Bone, Bone, Bone, Bone];
  const nameAll = <Name extends string>(names: readonly Name[]) =>
    Object.fromEntries(names.map((name) => [name, rest.shift()])) as Record<
      Name,
      Bone
    >;
  return {
    stool,
    body,
    hair,
    leftUpperArm,
    leftForearm,
    rightUpperArm,
    rightForearm,
    megaphone,
    hands: nameAll(hands),
    faces: nameAll(hostFaces),
  };
}

/** Like the gang, she gets finer strokes than the crates around her. */
function finish(part: Group, build: (part: Group) => void): void {
  build(part);
  part.traverse((child) => {
    if (child instanceof Part) child.strokes *= usualStrokes;
  });
}

/** Makes something built around the origin narrower towards its bottom. */
function taper(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute("position");
  for (let point = 0; point < position.count; point++) {
    const share = shareOfTop(position.getY(point) + tray.height / 2);
    position.setX(point, position.getX(point) * share);
    position.setZ(point, position.getZ(point) * share);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function shareOfTop(height: number): number {
  const bottom = tray.bottomWidth / tray.topWidth;
  return bottom + (1 - bottom) * (height / tray.height);
}

function buildTray(body: Group): void {
  const plastic = cel(plasticColor);
  const rim = cel(rimColor);
  const middle = cellHeight + tray.height / 2;
  const box = taper(createBlock(tray.topWidth, tray.height, tray.depth));
  // The face is on it, and nobody recognizes a face behind strokes.
  addPart(body, box, plastic, [0, middle, 0]).strokes = 0;

  // Cells for the roots stick out below. One is broken off.
  for (let column = 0; column < 4; column++) {
    for (const z of [-0.14, 0.14]) {
      if (column === 3 && z > 0) continue;
      const cell = createCylinder(0.125, 0.085, cellHeight, 4);
      const part = addPart(body, cell, plastic, [
        (column - 1.5) * 0.28,
        cellHeight / 2,
        z,
      ]);
      part.rotation.y = Math.PI / 4;
    }
  }
  addRoots(body);

  // The rim, with a corner that did not survive a delivery
  const top = soilHeight - 0.02;
  const front = tray.depth / 2 + 0.03;
  const half = tray.topWidth / 2 + 0.05;
  addPart(body, createBox(1.13, 0.13, 0.1, 0.02), rim, [-0.185, top, front]);
  addPart(body, createBox(0.24, 0.12, 0.09, 0.02), rim, [
    0.56,
    top - 0.05,
    front + 0.02,
  ]).rotation.set(0.2, 0, -0.35);
  addPart(body, createBox(half * 2, 0.13, 0.1, 0.02), rim, [0, top, -front]);
  for (const side of [-1, 1]) {
    addPart(body, createBox(0.1, 0.13, 0.66, 0.02), rim, [side * half, top, 0]);
  }
  addPart(
    body,
    createBox(tray.topWidth, 0.1, tray.depth, 0.04),
    cel("#4a2f1e"),
    [0, soilHeight - 0.01, 0],
  );
  addTape(body);
  addSticker(body);
}

function addRoots(body: Group): void {
  const paint = cel("#e6dcb8");
  for (const [x, length, drift] of [
    [0.36, 0.3, 0.07],
    [0.43, 0.22, -0.05],
    [0.48, 0.33, 0.05],
  ] as const) {
    const root = createTube(
      [
        new Vector3(x, cellHeight, 0.16),
        new Vector3(x + drift, cellHeight - length / 2, 0.2),
        new Vector3(x - drift * 0.5, cellHeight - length, 0.18),
      ],
      { radius: 0.017, segments: 8, sides: 5 },
    );
    addPart(body, root, paint);
  }
}

/** Two strips hold together what falls apart at the left. */
function addTape(body: Group): void {
  const tape = cel("#5a6a70");
  for (const [y, tilt] of [
    [0.3, 0.12],
    [0.44, -0.16],
  ] as const) {
    const half = (tray.topWidth / 2) * shareOfTop(y - cellHeight + 0.05);
    const strip = createBox(0.1, 0.085, 0.34, 0.01);
    const part = addPart(body, strip, tape, [-half + 0.04, y, 0.15]);
    part.rotation.x = tilt;
  }
}

/** Nobody wanted her, not even at half the price. */
function addSticker(body: Group): void {
  const drawing: Drawing = {
    width: 256,
    height: 128,
    draw(context) {
      context.fillStyle = palette.red;
      context.fillRect(0, 0, 256, 128);
      context.fillStyle = palette.bone;
      writeStencil(context, "-50", { x: 34, y: 26, height: 76 });
    },
  };
  const y = cellHeight + 0.2;
  const x = (tray.topWidth / 2) * shareOfTop(0.2);
  const sticker = addPart(
    body,
    createBox(0.02, 0.2, 0.36, 0.008),
    cel(palette.red),
    [x + 0.004, y, 0.02],
  );
  sticker.rotation.x = 0.2;
  const print = addDecal(
    body,
    createPanel(0.34, 0.18),
    flat("#ffffff", { drawing }),
    [x + 0.017, y, 0.02],
  );
  print.rotation.set(0, Math.PI / 2, 0);
  print.rotateZ(-0.2);
}

function addFace(part: Group, drawing: Drawing): void {
  const height = 0.84;
  const panel = createPanel(height * faceStretch, height);
  const middle = cellHeight + tray.height * 0.47;
  const position = panel.getAttribute("position");
  for (let point = 0; point < position.count; point++) {
    const y = middle + position.getY(point);
    const front = (tray.depth / 2) * shareOfTop(y - cellHeight);
    position.setXYZ(point, position.getX(point), y, front + 0.004);
  }
  addDecal(part, panel, flat("#ffffff", { drawing, isPulledForward: true }));
}

/** A bar stool, because she has been here longer than everybody else. */
function buildStool(stool: Group): void {
  const steel = cel(palette.slate);
  addPart(stool, createCylinder(0.52, 0.5, 0.1, 28), cel("#8c2f22"), [
    0,
    seatHeight - 0.05,
    0,
  ]);
  addPart(stool, createCylinder(0.53, 0.53, 0.035, 28), steel, [
    0,
    seatHeight - 0.11,
    0,
  ]);
  for (let leg = 0; leg < 3; leg++) {
    const angle = 0.5 + (leg / 3) * 2 * Math.PI;
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    addRod(
      stool,
      new Vector3(x * 0.3, seatHeight - 0.12, z * 0.3),
      new Vector3(x * 0.52, 0, z * 0.52),
      0.036,
      steel,
    );
  }
  const ring = addPart(stool, createRing(0.41, 0.024, 6, 28), steel, [
    0,
    seatHeight * 0.42,
    0,
  ]);
  ring.rotation.x = Math.PI / 2;
}

/** Cress that nobody has ever cut, leaning wherever the light was. */
function growTufts(): ((tuft: Group) => void)[] {
  const random = createRandom(77);
  const tufts: { stems: ((tuft: Group) => void)[] }[] = [
    { stems: [] },
    { stems: [] },
    { stems: [] },
  ];
  const count = 78;
  const leafShape = createBall(0.085, 9, 6);
  for (let index = 0; index < count; index++) {
    const across = random.between(-1, 1);
    const depth = random.between(-1, 1);
    const tuft = across < -0.35 ? 0 : across < 0.35 ? 1 : 2;
    const middle = (tuft - 1) * 0.45;
    const x = across * 0.62 - middle;
    const z = depth * 0.23;
    // Highest a bit left of the middle, like a wave that breaks to the right.
    const height =
      0.34 +
      0.52 * Math.exp(-(((across + 0.25) / 0.55) ** 2)) +
      random.between(-0.1, 0.16);
    const lean = across * 0.34 + random.between(-0.2, 0.3);
    const tilt = depth * 0.22 + random.between(-0.1, 0.12);
    const color = random.pick(leafColors);
    const turn = random.between(0, 3);
    const size = random.between(0.85, 1.25);
    tufts[tuft]?.stems.push((group) => {
      const tip = new Vector3(x + lean * 0.8, height, z + tilt);
      const stem = createTube(
        [
          new Vector3(x, -0.03, z),
          new Vector3(x + lean * 0.25, height * 0.55, z + tilt * 0.4),
          tip,
        ],
        { radius: 0.014, segments: 5, sides: 4 },
      );
      addPart(group, stem, cel(stemColor));
      const crown = addGroup(group, tip.toArray());
      crown.rotation.set(0.35, turn, -lean * 0.6);
      for (const side of [-1, 1]) {
        const leaf = addPart(crown, leafShape, cel(color), [
          side * 0.075 * size,
          0.02,
          0,
        ]);
        leaf.scale.set(1.15 * size, 0.42 * size, 0.8 * size);
        leaf.rotation.z = side * 0.45;
      }
    });
  }
  return tufts.map(
    ({ stems }) =>
      (group: Group) =>
        stems.forEach((add) => add(group)),
  );
}

const origin = new Vector3();
const upperEnd = new Vector3(0, -armLengths[0], 0);
const lowerEnd = new Vector3(0, -armLengths[1], 0);
const fist: FistLook = { size: 0.82, color: stemColor };

function buildUpperArm(arm: Group): void {
  const limb = { start: origin, middle: upperEnd, end: upperEnd };
  addUpperArm(arm, limb, armRadii, stemColor);
}

function buildForearm(arm: Group): void {
  const limb = { start: origin, middle: origin, end: lowerEnd };
  addForearm(arm, limb, armRadii, stemColor);
  // A rubber band from the cash desk
  addPart(arm, createCylinder(0.085, 0.085, 0.07, 14), cel("#c23a2a"), [
    0,
    -armLengths[1] * 0.8,
    0,
  ]);
}

function addHandAtEnd(arm: Group, kind: Hand): void {
  const hand = addGroup(arm, lowerEnd.toArray());
  hand.scale.setScalar(fist.size);
  addPalm(hand, fist);
  if (kind !== "POINTING") return addFingers(hand, fist, kind === "OPEN");
  const skin = cel(fist.color);
  addPart(hand, createCapsule(0.04, 0.25, 10), skin, [-0.09, -0.3, 0.02]);
  for (let finger = 1; finger < 4; finger++) {
    addPart(hand, createBox(0.062, 0.13, 0.15, 0.028), skin, [
      -0.096 + finger * 0.064,
      -0.2,
      0.05,
    ]);
  }
  const thumb = addPart(
    hand,
    createCapsule(0.04, 0.1),
    skin,
    [0.13, -0.12, 0.08],
  );
  thumb.rotation.z = 0.5;
}

/** Points along z, and is held at its handle in the origin. */
function buildMegaphone(megaphone: Group): void {
  const red = cel(palette.red);
  const bone = cel(palette.bone);
  const lift = 0.2;
  const add = (
    geometry: BufferGeometry,
    paint: typeof red,
    z: number,
    y = lift,
  ) => {
    const part = addPart(megaphone, geometry, paint, [0, y, z]);
    part.rotation.x = Math.PI / 2;
    return part;
  };
  add(createCylinder(0.13, 0.1, 0.2, 20), cel(palette.rubber), -0.2);
  add(createCylinder(0.13, 0.13, 0.22, 20), bone, -0.02);
  add(createCylinder(0.34, 0.12, 0.5, 26), red, 0.33);
  add(createRing(0.345, 0.032, 8, 28), bone, 0.58).rotation.x = 0;
  // What is inside is dark, so that the horn looks deep.
  add(createCylinder(0.315, 0.2, 0.02, 26), cel(palette.rubber), 0.575);
  add(createBall(0.085, 12, 8), bone, 0.6);
  // A dent with tape over it
  const tape = addPart(
    megaphone,
    createPlank(0.2, 0.012, 0.15, 1),
    cel("#5a6a70"),
    [0.02, lift + 0.225, 0.32],
  );
  tape.rotation.set(-0.4, 0.3, 0);
  addPart(
    megaphone,
    createBox(0.08, 0.2, 0.09, 0.02),
    cel(palette.rubber),
    [0, 0.02, 0],
  );
  // The strap
  const strap: FlatPoint[] = [
    [-0.03, 0],
    [0.03, 0],
    [0.045, -0.34],
    [-0.015, -0.36],
  ];
  addPart(
    megaphone,
    createSlab(strap, 0.015),
    cel(palette.rubber),
    [0, 0.08, -0.24],
  );
}
