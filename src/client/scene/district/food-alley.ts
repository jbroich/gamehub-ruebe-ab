import { type Object3D, QuadraticBezierCurve3, TubeGeometry } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  type Position,
  toVector,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import { addNeon, type NeonTube } from "./props.ts";

const pot: NeonTube[] = [
  {
    color: palette.neonBlue,
    isClosed: true,
    points: [
      [-0.28, 0.08],
      [-0.2, -0.17],
      [0.2, -0.17],
      [0.28, 0.08],
    ],
  },
  {
    color: palette.neonYellow,
    points: [
      [-0.12, 0.16],
      [-0.06, 0.22],
    ],
  },
  {
    color: palette.neonYellow,
    points: [
      [0.1, 0.16],
      [0.16, 0.22],
    ],
  },
];

const cleaver: NeonTube[] = [
  {
    color: palette.neonOrange,
    isClosed: true,
    points: [
      [-0.32, 0.1],
      [0.08, 0.1],
      [0.08, -0.12],
      [-0.22, -0.12],
    ],
  },
  {
    color: palette.neonYellow,
    points: [
      [0.08, 0.05],
      [0.33, 0.05],
    ],
  },
];

const flame: NeonTube[] = [
  {
    color: "#ff5a2a",
    isClosed: true,
    points: [
      [0, 0.2],
      [0.17, -0.05],
      [0.08, -0.19],
      [-0.08, -0.19],
      [-0.17, -0.02],
      [-0.05, 0.02],
    ],
  },
];

const fork: NeonTube[] = [
  {
    color: palette.neonGreen,
    points: [
      [-0.3, 0],
      [0.05, 0],
    ],
  },
  {
    color: palette.neonGreen,
    points: [
      [0.3, 0.12],
      [0.05, 0.12],
      [0.05, -0.12],
      [0.3, -0.12],
    ],
  },
  {
    color: palette.neonGreen,
    points: [
      [0.05, 0],
      [0.3, 0],
    ],
  },
];

export function buildFoodAlley(district: Object3D): void {
  addStall(district, -8.2, 14.7, palette.rust, pot);
  addStall(district, -4.7, 14.4, palette.teal, cleaver);
  addStall(district, 4.5, 14.4, palette.leaf, flame);
  addStall(district, 8, 14.7, palette.purple, fork);
  for (const x of [-10.2, -1.9, 3, 10.2]) {
    const pole = createCylinder(0.06, 0.08, 3, 12);
    addPart(addThing(district), pole, cel("#2f2a38"), [x, 1.5, 15.5]);
  }
  addLightChain(district, [-10.2, 2.95, 15.5], [-1.9, 2.95, 15.5]);
  addLightChain(district, [3, 2.95, 15.5], [10.2, 2.95, 15.5]);
  addTable(district, -5.45, 20.5);
  addTable(district, -1.8, 20.7);
  addTable(district, 4.1, 20.4);
  addTable(district, 7.75, 20.6);
}

function addStall(
  district: Object3D,
  x: number,
  z: number,
  color: string,
  sign: readonly NeonTube[],
): void {
  const stall = addThing(district, [x, 0, z]);
  const counter = createBox(2.5, 0.85, 0.85, 0.04);
  addPart(stall, counter, cel(palette.oldWood), [0, 0.43, 0]);
  const top = createBox(2.7, 0.1, 1, 0.03);
  addPart(stall, top, cel(palette.palePlank), [0, 0.9, 0]);
  addDecal(stall, createPanel(2.4, 0.95), flat("#f7a52c"), [0, 1.45, -0.4]);
  const backWall = createBox(2.6, 1, 0.06, 0.02);
  addPart(stall, backWall, cel("#5a2a18"), [0, 1.45, -0.46]);
  for (const side of [-1, 1]) {
    const post = createBox(0.1, 2.2, 0.1, 0.02);
    addPart(stall, post, cel(palette.iron), [side * 1.25, 1.1, 0.4]);
  }
  addAwning(stall, x, color);
  for (let kettle = 0; kettle < 3; kettle++) {
    addPart(stall, createCylinder(0.2, 0.17, 0.24, 20), cel(palette.slate), [
      -0.75 + kettle * 0.7,
      1.06,
      0.05,
    ]);
  }
  const board = createBox(0.95, 0.6, 0.1, 0.04);
  addPart(stall, board, cel(palette.signboard), [0.7, 2.72, 0.1]);
  addNeon(stall, sign, [0.7, 2.72, 0.18], {
    radius: 0.03,
    segments: 40,
    sides: 6,
    tension: 0.2,
  });
}

function addAwning(stall: Object3D, stallX: number, color: string): void {
  const awning = addGroup(stall, [0, 2.2, 0.1]);
  awning.rotation.x = 0.3;
  const stripeCount = 8;
  const width = 2.9 / stripeCount;
  for (let stripe = 0; stripe < stripeCount; stripe++) {
    const x = (stripe - 3.5) * width;
    const paint = cel(stripe % 2 ? palette.bone : color);
    addPart(awning, createBox(width, 0.07, 1.4, 0.02), paint, [x, 0, 0]);
    // The fringe is torn, at each stall in another place.
    const isTorn = Math.trunc(stripe * 5 + stallX) % 7 === 0;
    if (isTorn) continue;
    const fringe = createBox(width, 0.26, 0.05, 0.02);
    addPart(awning, fringe, paint, [x, -0.1, 0.7]);
  }
}

function addLightChain(district: Object3D, from: Position, to: Position): void {
  const [start, end] = [toVector(from), toVector(to)];
  const middle = start.clone().lerp(end, 0.5);
  middle.y -= 0.7;
  const cable = new QuadraticBezierCurve3(start, middle, end);
  const tube = new TubeGeometry(cable, 40, 0.018, 5);
  addDecal(district, tube, flat(palette.ink));
  for (let bulb = 1; bulb < 12; bulb++) {
    const { x, y, z } = cable.getPoint(bulb / 12);
    const color = bulb % 2 ? palette.lampLight : palette.fire;
    addDecal(district, createBall(0.075, 10, 8), flat(color), [x, y - 0.08, z]);
  }
}

function addTable(district: Object3D, x: number, z: number): void {
  const table = addThing(district, [x, 0, z]);
  const barrel = createCylinder(0.36, 0.36, 0.8, 28);
  addPart(table, barrel, cel(palette.slate), [0, 0.4, 0]);
  const top = createCylinder(0.62, 0.62, 0.08, 28);
  addPart(table, top, cel(palette.plank), [0, 0.84, 0]);
  for (const side of [-1, 1]) {
    const stool = createCylinder(0.2, 0.22, 0.45, 16);
    addPart(table, stool, cel(palette.rust), [side * 0.95, 0.23, 0.1]);
  }
  const mug = createCylinder(0.1, 0.08, 0.2, 12);
  addPart(table, mug, cel(palette.bone), [0.15, 0.97, 0.1]);
}
