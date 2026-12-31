import { type Object3D, Vector3 } from "three";
import type { GagKind } from "../../../shared/gags.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addGroup, addPart, addRod } from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCone,
  createCylinder,
  createDisc,
  createRing,
  createTube,
} from "../shapes/geometries.ts";
import type { BuildPiece } from "./debris.ts";

/** How high a bucket is, for whoever puts one on. */
export const bucketHeight = 0.56;
const beanRed = "#b8452a";
const chiliRed = "#f02a18";
const sack = "#8a5f35";

/** Points forward, along z. The middle of the fist is the origin. */
function addGlove(glove: Object3D): void {
  const leather = cel(palette.red);
  const fist = addPart(glove, createBall(0.27, 20, 14), leather);
  fist.scale.set(1, 0.92, 1.08);
  addPart(
    glove,
    createBall(0.12, 14, 10),
    leather,
    [0.2, 0.09, -0.02],
  ).scale.z = 1.5;
  const cuff = createCylinder(0.19, 0.22, 0.2, 20);
  addPart(glove, cuff, cel(palette.bone), [0, 0, -0.3]).rotation.x =
    -Math.PI / 2;
  const seam = createRing(0.2, 0.03, 8, 20);
  addPart(glove, seam, cel(palette.acid), [0, 0, -0.21]);
}

/** Along z from 0 to 1, so that it can be stretched as far as it has to. */
export const buildSpring: BuildPiece = (spring) => {
  const turns = 7;
  const corners = 8;
  const points = Array.from({ length: turns * corners + 1 }, (_, index) => {
    const angle = (2 * Math.PI * index) / corners;
    return new Vector3(
      Math.cos(angle) * 0.13,
      Math.sin(angle) * 0.13,
      index / (turns * corners),
    );
  });
  const wire = createTube(points, { radius: 0.028, segments: 84, sides: 5 });
  addPart(spring, wire, cel(palette.steel));
};

/** Stands upright. The bottom is the origin. */
function addBucket(bucket: Object3D): void {
  const steel = cel(palette.steel);
  const wall = createCylinder(0.38, 0.29, bucketHeight, 24);
  addPart(bucket, wall, steel, [0, bucketHeight / 2, 0]);
  for (const height of [0.14, bucketHeight]) {
    const radius = 0.3 + (0.09 * height) / bucketHeight;
    const hoop = createRing(radius, 0.028, 8, 26);
    addPart(bucket, hoop, cel(palette.slate), [0, height, 0]).rotation.x =
      Math.PI / 2;
  }
  const dent = createBox(0.2, 0.12, 0.04, 0.02);
  addPart(bucket, dent, cel(palette.rust), [0.05, 0.3, 0.335]).rotation.x =
    -0.15;
  const inside = createDisc(0.35, 24);
  addDecal(bucket, inside, flat(palette.ink), [
    0,
    bucketHeight + 0.005,
    0,
  ]).rotation.x = -Math.PI / 2;
}

function addBeans(can: Object3D): void {
  const tin = createCylinder(0.26, 0.26, 0.56, 22);
  addPart(can, tin, cel(palette.steel), [0, 0.28, 0]);
  const label = createCylinder(0.272, 0.272, 0.34, 22);
  addPart(can, label, cel(palette.neonGreen), [0, 0.28, 0]);
  for (const [x, y] of [
    [-0.08, 0.3],
    [0.07, 0.24],
    [0.02, 0.36],
  ] as const) {
    const bean = addPart(can, createBall(0.065, 10, 8), cel(beanRed), [
      x,
      y,
      0.265,
    ]);
    bean.scale.set(1.35, 0.85, 0.5);
    bean.rotation.z = x * 9;
  }
  // Open since yesterday
  for (let bean = 0; bean < 7; bean++) {
    const angle = bean * 2.4;
    const reach = 0.05 + 0.018 * bean;
    addPart(can, createBall(0.075, 9, 7), cel(beanRed), [
      Math.cos(angle) * reach,
      0.57 + (bean % 3) * 0.02,
      Math.sin(angle) * reach,
    ]).scale.x = 1.3;
  }
  const lid = addPart(
    can,
    createCylinder(0.25, 0.25, 0.02, 20),
    cel("#b9c7ca"),
    [-0.2, 0.74, -0.05],
  );
  lid.rotation.z = 1.15;
}

function addChili(chili: Object3D): void {
  const body = createTube(
    [
      new Vector3(0, 0.62, 0),
      new Vector3(0.02, 0.42, 0),
      new Vector3(0.1, 0.2, 0),
      new Vector3(0.28, 0.04, 0),
    ],
    { radius: 0.13, segments: 22, sides: 12 },
  );
  addPart(chili, body, cel(chiliRed));
  const tip = addPart(
    chili,
    createCone(0.13, 0.24, 12),
    cel(chiliRed),
    [0.36, -0.02, 0],
  );
  tip.rotation.z = -1.95;
  const cap = addPart(
    chili,
    createCone(0.18, 0.16, 7),
    cel(palette.leaf),
    [0, 0.66, 0],
  );
  cap.rotation.y = 0.4;
  addRod(
    chili,
    new Vector3(0, 0.7, 0),
    new Vector3(-0.09, 0.9, 0),
    0.035,
    cel(palette.darkLeaf),
  );
}

function addManure(bag: Object3D): void {
  const cloth = cel(sack);
  addPart(bag, createBall(0.33, 18, 12), cloth, [0, 0.28, 0]).scale.y = 0.95;
  addPart(bag, createCone(0.24, 0.3, 14), cloth, [0, 0.6, 0]).rotation.x =
    Math.PI;
  const cord = createRing(0.1, 0.035, 8, 16);
  addPart(bag, cord, cel(palette.acid), [0, 0.54, 0]).rotation.x = Math.PI / 2;
  // An arrow that points up, because that is what it is good for
  const green = cel(palette.neonGreen);
  addPart(bag, createBox(0.1, 0.18, 0.05, 0.01), green, [0, 0.2, 0.32]);
  const head = addPart(bag, createCone(0.15, 0.15, 3), green, [0, 0.36, 0.3]);
  head.scale.z = 0.35;
}

/** Every gag stands on its origin, except for the glove, which floats. */
export const gagBuilders: Readonly<Record<GagKind, BuildPiece>> = {
  GLOVE: addGlove,
  BUCKET: addBucket,
  BEANS: addBeans,
  CHILI: addChili,
  MANURE: addManure,
};

/** Made of whatever was hanging on the line. The strings meet at the origin. */
export const buildParachute: BuildPiece = (parachute) => {
  const colors = [palette.acid, palette.bone];
  const top = addGroup(parachute, [0, 1.05, 0]);
  const cloth = createBall(0.62, 16, 10);
  const dome = addPart(top, cloth, cel(palette.acid));
  dome.scale.y = 0.5;
  for (let stripe = 0; stripe < 4; stripe++) {
    const band = createBox(0.16, 0.05, 1.05, 0.02);
    const part = addPart(
      top,
      band,
      cel(colors[1] ?? palette.bone),
      [0, 0.285, 0],
    );
    part.rotation.y = (stripe * Math.PI) / 4;
    part.scale.z = 0.55;
  }
  for (const [x, z] of [
    [-0.5, -0.2],
    [0.5, -0.2],
    [0.3, 0.45],
    [-0.3, 0.45],
  ] as const) {
    const cord = cel(palette.ink);
    addRod(parachute, new Vector3(), new Vector3(x, 1.02, z), 0.014, cord);
  }
};
