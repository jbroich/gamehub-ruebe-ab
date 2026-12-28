import { type Object3D, Vector3 } from "three";
import type { FigureLook } from "../figures/design.ts";
import { addBand } from "../figures/limbs.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addRod } from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCloth,
  createCone,
  createCylinder,
  createRing,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { paintWatchmanFace } from "./watchman-face.ts";

const skinColor = "#c8ad7c";
const wartColor = "#b39461";
const rootColor = "#8d7044";
const uniformColor = "#2f4468";
const darkUniform = "#1f2d49";

/** From the fist to the glass of the torch. */
export const torchLength = 0.62;

const profile: readonly FlatPoint[] = [
  [0, 0.6],
  [0.52, 0.62],
  [0.9, 0.86],
  [1.04, 1.2],
  [1, 1.56],
  [0.82, 1.9],
  [0.52, 2.12],
  [0, 2.2],
];

/**
 * The night watchman, a celeriac: a lump full of warts with roots for a beard.
 * He has worn the same uniform for thirty years, and he does not get up for
 * anybody. Not one of the gang, and larger than all of them.
 */
export const celeriac: FigureLook = {
  size: 1,
  stance: {
    leftArm: [
      [0.6, -0.8, 0.2],
      [-0.1, -0.9, 0.5],
    ],
    rightArm: [
      [0.6, -0.8, 0.2],
      [-0.1, -0.9, 0.5],
    ],
    leftLeg: [
      [0.2, -1, 0.2],
      [0.1, -1, 0],
    ],
    rightLeg: [
      [0.2, -1, 0.2],
      [0.1, -1, 0],
    ],
  },
  waist: { from: 0.75, to: 1.3 },
  crown: { at: [0, 2.02, 0.05], length: 0.6 },
  body: {
    profile,
    depth: 0.88,
    bendAt: (height) => [0.05 * Math.sin(height * 2.4), 0.03 * (height - 1)],
    paint: cel("#ffffff", {
      drawing: { width: 1024, height: 512, draw: drawSkin },
    }),
    ribs: { count: 7, strength: 0.018 },
  },
  face: {
    width: 1.36,
    height: 1.2,
    at: 1.5,
    paint: () => paintWatchmanFace("ASLEEP"),
  },
  shoulder: [0.92, 1.5],
  hip: [0.36, 0.76],
  armLengths: [0.56, 0.52],
  armRadii: [0.21, 0.21, 0.17],
  armColor: uniformColor,
  legLengths: [0.42, 0.4],
  legRadii: [0.24, 0.2, 0.17],
  legColor: darkUniform,
  fist: { size: 1.5, color: skinColor, isAlwaysClosed: true },
  boot: { size: 1.45, color: "#2a2228", sole: "#15111b" },
  dress({ trunk, crown }, body) {
    addWarts(trunk, (x, y) => body.frontAt(x, y));
    addBeard(trunk);
    addJacket(trunk);
    addBelt(trunk);
    addCap(crown);
  },
  dressArm(forearm, arm) {
    addBand(forearm, arm, [0.3, 0.02], [0.2, 0.215], palette.acid);
  },
  dressHand(hand, side) {
    if (side === 1) addTorch(hand);
  },
};

function addWarts(
  trunk: Object3D,
  frontAt: (x: number, y: number) => Vector3,
): void {
  // His nose is the largest of them.
  const nose = frontAt(0.02, 1.44).add(new Vector3(0, 0, 0.02));
  addPart(trunk, createBall(0.21, 20, 14), cel(wartColor), nose.toArray());
  const nostril = frontAt(0.13, 1.38).add(new Vector3(0, 0, 0.08));
  addPart(trunk, createBall(0.1, 14, 10), cel(wartColor), nostril.toArray());
  for (const [x, y, size] of [
    [-0.72, 1.32, 0.09],
    [0.7, 1.62, 0.1],
    [-0.5, 1.86, 0.075],
    [0.36, 1.98, 0.06],
    [0.78, 1.2, 0.07],
    [-0.82, 1.6, 0.06],
  ] as const) {
    const wart = createBall(size, 12, 8);
    addPart(trunk, wart, cel(wartColor), frontAt(x, y).toArray());
  }
}

/** Roots grow out of his chin, thick ones and thin ones. */
function addBeard(trunk: Object3D): void {
  const random = createRandom(11);
  const count = 15;
  for (let root = 0; root < count; root++) {
    const across = (root / (count - 1)) * 2 - 1;
    const x = across * 0.56;
    const front = 0.94 - 0.24 * across ** 2;
    const length =
      (0.62 - 0.26 * Math.abs(across)) * random.between(0.75, 1.15);
    const sway = random.between(-0.09, 0.09);
    const tube = createTube(
      [
        new Vector3(x, 1.2 - 0.06 * across ** 2, front - 0.05),
        new Vector3(x * 1.05 + sway * 0.4, 1.12 - length * 0.35, front + 0.08),
        new Vector3(x * 0.95 + sway, 1.16 - length * 0.75, front + 0.09),
        new Vector3(x * 0.85 + sway * 0.6, 1.14 - length, front + 0.02),
      ],
      { radius: random.between(0.035, 0.07), segments: 10, sides: 6 },
    );
    const color = root % 3 === 0 ? "#a5864f" : rootColor;
    addPart(trunk, tube, cel(color));
  }
}

function addJacket(trunk: Object3D): void {
  const cloth = createCloth(
    [
      [0.66, 0.66],
      [0.97, 0.88],
      [1.1, 1.2],
      [1.07, 1.5],
      [0.94, 1.74],
    ],
    0.78,
  );
  addPart(trunk, cloth, cel(uniformColor), [0, 0, 0.01]).scale.z = 0.9;
  const collar = createCloth(
    [
      [0.95, 1.7],
      [1.06, 1.84],
      [1.03, 1.9],
    ],
    1.05,
  );
  addPart(trunk, collar, cel(darkUniform), [0, 0, 0]).scale.z = 0.9;
  for (const side of [-1, 1]) {
    // Epaulettes, for all the rank he never got.
    const board = createBox(0.36, 0.07, 0.26, 0.03);
    const part = addPart(trunk, board, cel(palette.acid), [
      side * 1,
      1.74,
      0.02,
    ]);
    part.rotation.z = side * -0.5;
    for (const height of [0.92, 1.16, 1.4]) {
      const button = createBall(0.055, 12, 8);
      const angle = 0.83 + (height - 0.92) * 0.04;
      const reach = 1.12 - Math.abs(height - 1.2) * 0.3;
      addPart(trunk, button, cel(palette.acid), [
        side * Math.sin(angle) * reach,
        height,
        Math.cos(angle) * reach * 0.9 + 0.03,
      ]);
    }
  }
}

/** With the keys to everything in here. */
function addBelt(trunk: Object3D): void {
  const belt = createCylinder(0.86, 0.68, 0.15, 48);
  addPart(trunk, belt, cel(palette.rubber), [0, 0.74, 0.01]).scale.z = 0.9;
  const buckle = createBox(0.28, 0.2, 0.07, 0.02);
  addPart(trunk, buckle, cel(palette.steel), [0, 0.74, 0.72]);
  const ring = createRing(0.13, 0.02, 6, 16);
  addPart(trunk, ring, cel(palette.steel), [0.52, 0.6, 0.64]);
  for (const [turn, length] of [
    [-0.35, 0.24],
    [0.05, 0.3],
    [0.42, 0.22],
  ] as const) {
    const key = createBox(0.05, length, 0.025, 0.01);
    const part = addPart(trunk, key, cel(palette.acid), [
      0.52 + Math.sin(turn) * 0.24,
      0.6 - Math.cos(turn) * 0.24,
      0.67,
    ]);
    part.rotation.z = turn;
  }
}

/** Slides over his eyes as soon as he sleeps. Stalks grow out below it. */
function addCap(crown: Object3D): void {
  const green = cel("#6f8a3c");
  for (const [x, z, turn] of [
    [-0.34, -0.28, 0.5],
    [-0.1, -0.42, 0.15],
    [0.2, -0.38, -0.25],
    [0.4, -0.2, -0.6],
  ] as const) {
    const stalk = createCone(0.09, 0.5, 6);
    const part = addPart(crown, stalk, green, [x, 2.34, z]);
    part.rotation.set(-0.5, 0, turn);
  }
  const cloth = cel(darkUniform);
  const band = createCylinder(0.5, 0.53, 0.2, 40);
  addPart(crown, band, cel(palette.red), [0, 2.2, 0.02]);
  const top = createCylinder(0.74, 0.52, 0.2, 40);
  addPart(crown, top, cloth, [0, 2.39, 0.04]);
  const lid = createCylinder(0.6, 0.75, 0.09, 40);
  addPart(crown, lid, cloth, [0, 2.52, 0.04]);
  const visor = createCylinder(0.56, 0.6, 0.05, 30);
  const part = addPart(crown, visor, cel(palette.rubber), [0, 2.12, 0.3]);
  part.scale.z = 0.72;
  part.rotation.x = 0.28;
  const badge = createCylinder(0.13, 0.13, 0.05, 6);
  const metal = addPart(crown, badge, cel(palette.acid), [0, 2.38, 0.67]);
  metal.rotation.x = Math.PI / 2 - 0.1;
}

/** Points where his arm points, so everybody sees where the light goes. */
function addTorch(hand: Object3D): void {
  // The hand is larger than drawn, the torch must not be.
  const scale = 1 / 1.5;
  const steel = cel("#6f7f88");
  const place = (y: number) => [0, -y * scale, 0.05] as const;
  const add = (
    front: number,
    back: number,
    length: number,
    y: number,
    paint = steel,
  ) =>
    addPart(
      hand,
      createCylinder(back * scale, front * scale, length * scale, 20),
      paint,
      place(y),
    );
  add(0.085, 0.085, 0.5, 0.22);
  add(0.17, 0.09, 0.16, 0.5);
  add(0.18, 0.18, 0.06, 0.6, cel(palette.rubber));
  const from = new Vector3(0, -(torchLength + 0.02) * scale, 0.05);
  const to = from.clone();
  to.y -= 0.02;
  addRod(hand, from, to, 0.155 * scale, cel(palette.bone));
}

function drawSkin(context: CanvasRenderingContext2D): void {
  const [width, height] = [1024, 512];
  context.fillStyle = skinColor;
  context.fillRect(0, 0, width, height);
  const random = createRandom(31);
  for (let spot = 0; spot < 90; spot++) {
    const [x, y] = [random.between(0, width), random.between(0, height)];
    context.beginPath();
    context.ellipse(
      x,
      y,
      random.between(3, 15),
      random.between(2, 7),
      random.between(-0.4, 0.4),
      0,
      7,
    );
    context.fillStyle = spot % 3 ? "#a98b59" : "#dcc696";
    context.fill();
  }
  // It grew in rings, and nobody ever peeled it.
  context.strokeStyle = "#96784a";
  for (let ring = 0; ring < 9; ring++) {
    const y = ((ring + 0.6) / 9) * height;
    context.lineWidth = random.between(2, 5);
    for (let dash = 0; dash < 7; dash++) {
      const x = random.between(0, width);
      const length = random.between(40, 120);
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo(
        x + length / 2,
        y + random.between(-9, 9),
        x + length,
        y + random.between(-5, 5),
      );
      context.stroke();
    }
  }
}

/** The glass shines as long as the torch is on. Hangs on his right hand. */
export function addGlow(hand: Object3D): void {
  const glass = createBall(0.16, 16, 10);
  addDecal(hand, glass, flat(palette.lampCore));
}
