import { type Group, type Object3D, Shape, ShapeGeometry } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { createFlickeringNeon, type Mover } from "./life.ts";
import {
  addContainer,
  addCrate,
  addLightOnGround,
  addNeon,
  addPlankway,
  addWheel,
  createHazardStripes,
  type NeonTube,
} from "./props.ts";

export const containerColors = {
  red: [palette.rust, palette.darkRust],
  teal: [palette.teal, palette.darkTeal],
  blue: [palette.blue, palette.darkTeal],
  orange: [palette.orange, "#b8570f"],
  purple: [palette.purple, "#5f3b78"],
} as const;

/** The wholesale market. Returns everything that can move. */
export function buildMarket(district: Object3D): {
  flames: Group;
  forklift: Group;
  cleaver: Mover;
} {
  buildHall(district);
  const cleaver = buildNeonSign(district);
  buildLoadingRamp(district);
  addContainer(district, [3.85, 0, -2.55], 3.85, containerColors.red);
  addContainer(district, [7.85, 0, -2.55], 3.85, containerColors.teal);
  addPlankway(district, [1.9, 1.48, -2.55], [0.2, 0.95, -2.55], 1.3, 6);
  addPlankway(district, [9.6, 0.02, 0.95], [9.05, 1.5, -1.6], 1.25, 9);
  addCrates(district);
  const forklift = buildForklift(district);
  const flames = buildFireBarrel(district);
  buildTruck(district);
  buildTrafficCone(district);
  addPennant(district, [-6.3, 0.9, -4.3], "#9a62b8");
  addPennant(district, [5.6, 1.5, -3.2], "#8fb63f");
  return { flames, forklift, cleaver };
}

export function buildHall(district: Object3D): void {
  const hall = addThing(district, [0, 0, -6.3]);
  addPart(hall, createBox(21.4, 4.1, 2, 0.03), cel("#8c4a35"), [0, 2.05, 0]);
  addPart(hall, createBox(21.8, 0.22, 2.3, 0.03), cel("#3a2430"), [0, 4.15, 0]);
  const sawtooth: FlatPoint[] = [
    [0, 0],
    [3, 0],
    [3, 1],
  ];
  for (let tooth = 0; tooth < 7; tooth++) {
    const color = tooth % 2 ? "#5b3340" : "#6b3a44";
    addPart(hall, createSlab(sawtooth, 1.9), cel(color), [
      -10.6 + tooth * 3.03,
      4.2,
      -0.95,
    ]);
  }
  const random = createRandom(6);
  for (let brick = 0; brick < 70; brick++) {
    const shape = createPanel(random.between(0.25, 0.5), 0.05);
    const [x, y] = [random.between(-10.4, 10.4), random.between(1.5, 3.95)];
    addDecal(hall, shape, flat("#5e2c28"), [x, y, 1.006]);
  }
  // The first three gates open to the loading ramp, the others to the street.
  addGate(hall, -8.3, 0.9, true);
  addGate(hall, -5, 0.9, false);
  addGate(hall, -1.7, 0.9, true);
  addGate(hall, 3.9, 0, false);
  addGate(hall, 7.4, 0, false);
}

function addGate(
  hall: Object3D,
  x: number,
  floor: number,
  isOpen: boolean,
): void {
  const frame = createBox(2.3, 2.5, 0.16, 0.03);
  addPart(hall, frame, cel("#2a1c26"), [x, floor + 1.2, 1]);
  if (!isOpen) {
    for (let slat = 0; slat < 10; slat++) {
      const color = slat % 2 ? "#7d9196" : palette.steel;
      addPart(hall, createBox(1.95, 0.2, 0.07, 0.02), cel(color), [
        x,
        floor + 0.12 + slat * 0.22,
        1.12,
      ]);
    }
    return;
  }
  addDecal(hall, createPanel(1.95, 2.2), flat(palette.windowLight), [
    x,
    floor + 1.1,
    1.1,
  ]);
  addDecal(hall, createPanel(1.95, 0.5), flat(palette.lampCore), [
    x,
    floor + 0.5,
    1.103,
  ]);
  for (let slat = 0; slat < 2; slat++) {
    addPart(hall, createBox(1.95, 0.2, 0.06, 0.02), cel(palette.steel), [
      x,
      floor + 2.18 - slat * 0.22,
      1.12,
    ]);
  }
  const goods = [
    { x: -0.6, height: 0.8, width: 0.6 },
    { x: 0.05, height: 0.45, width: 0.5 },
    { x: 0.62, height: 1.1, width: 0.55 },
  ];
  for (const { x: offset, height, width } of goods) {
    addDecal(hall, createPanel(width, height), flat("#5a2a18"), [
      x + offset,
      floor + height / 2,
      1.106,
    ]);
  }
}

const cleaverTubes: readonly NeonTube[] = [
  {
    color: palette.neonBlue,
    isClosed: true,
    points: [
      [0.35, 0.5],
      [1.2, 0.5],
      [1.2, -0.12],
      [0.35, -0.12],
    ],
  },
  {
    color: palette.neonYellow,
    points: [
      [1.2, 0.4],
      [1.62, 0.4],
    ],
  },
  {
    color: palette.neonYellow,
    points: [
      [1.2, 0.28],
      [1.62, 0.28],
    ],
  },
];

/** A turnip and a cleaver, and the cleaver has a loose contact. */
function buildNeonSign(district: Object3D): Mover {
  const sign = addThing(district, [5.7, 4.3, -5.2]);
  sign.scale.setScalar(0.88);
  for (const x of [-1.2, 1.2]) {
    const post = createCylinder(0.05, 0.05, 1);
    addPart(sign, post, cel("#2a1c26"), [x, -0.2, -0.1]);
  }
  const board = createBox(3.5, 1.65, 0.2, 0.05);
  addPart(sign, board, cel(palette.signboard), [0, 0.85, 0]);
  addNeon(
    sign,
    [
      {
        color: palette.neonOrange,
        isClosed: true,
        points: [
          [-1.35, -0.08],
          [-1.1, 0.27],
          [-0.72, 0.28],
          [-0.45, 0.02],
          [-0.72, -0.24],
          [-1.1, -0.24],
        ],
      },
      {
        color: palette.neonOrange,
        points: [
          [-0.45, 0.02],
          [-0.2, 0.02],
          [0, 0],
        ],
      },
      {
        color: palette.neonGreen,
        points: [
          [-1.33, 0.1],
          [-1.5, 0.42],
        ],
      },
      {
        color: palette.neonGreen,
        points: [
          [-1.28, 0.18],
          [-1.22, 0.55],
        ],
      },
      {
        color: palette.neonGreen,
        points: [
          [-1.4, 0],
          [-1.62, 0.16],
        ],
      },
    ],
    [0, 0.85, 0.16],
    { radius: 0.042, segments: 90, sides: 8, tension: 0.15 },
  );
  const place: Position = [5.7, 5.05, -5.06];
  return createFlickeringNeon(district, cleaverTubes, place, 0.88, 0.3);
}

function buildLoadingRamp(district: Object3D): void {
  const ramp = addThing(district, [-4.7, 0, -3.45]);
  addPart(ramp, createBox(10.2, 0.9, 3.8, 0.04), cel("#8fa09a"), [0, 0.45, 0]);
  const stripes = flat("#ffffff", {
    drawing: createHazardStripes(10.2, 0.26, 26),
  });
  addDecal(ramp, createPanel(10.2, 0.26), stripes, [0, 0.76, 1.905]);
  for (let buffer = 0; buffer < 7; buffer++) {
    addPart(ramp, createBox(0.34, 0.5, 0.16, 0.04), cel(palette.rubber), [
      -4.6 + buffer * 1.53,
      0.32,
      1.95,
    ]);
  }
  for (let step = 0; step < 4; step++) {
    const height = 0.225 * (4 - step);
    const block = createBox(1.5, height, 0.42, 0.02);
    addPart(ramp, block, cel(palette.concrete), [
      -4.25,
      height / 2,
      2.1 + step * 0.42,
    ]);
  }
}

function addCrates(district: Object3D): void {
  addCrate(district, [-2.6, 0, 1], 1.05, 0.12);
  addCrate(district, [-1.45, 0, 1.15], 1, -0.15);
  addCrate(district, [-2.05, 1.05, 1], 0.95, 0.3, palette.palePlank);
  addCrate(district, [-0.55, 0, 0.75], 0.72, 0.5, palette.palePlank);
  addCrate(district, [11.6, 0, 2.1], 1, 0.3);
  addCrate(district, [-8.7, 0.9, -4.2], 0.8, 0.2);
  addCrate(district, [-1, 0.9, -4.55], 0.75, -0.1);
}

/** At its origin it touches the ground, the forks point to the left. */
function buildForklift(district: Object3D): Group {
  const forklift = addThing(district, [-5.7, 0, 1.15], -0.55);
  forklift.scale.setScalar(0.95);
  const yellow = cel(palette.acid);
  const black = cel(palette.rubber);
  const iron = cel(palette.iron);
  addPart(forklift, createBox(1.5, 0.55, 1, 0.08), yellow, [0.1, 0.55, 0]);
  addPart(forklift, createBox(0.55, 0.6, 0.96, 0.1), yellow, [0.72, 0.95, 0]);
  addPart(forklift, createBox(0.5, 0.14, 0.7, 0.04), black, [0.22, 0.92, 0]);
  addPart(forklift, createBox(0.12, 0.5, 0.7, 0.04), black, [0.46, 1.14, 0]);
  for (const x of [-0.35, 0.8]) {
    for (const z of [0.42, -0.42]) {
      const post = createCylinder(0.035, 0.035, 1.25, 10);
      addPart(forklift, post, black, [x, 1.35, z]);
    }
  }
  addPart(forklift, createBox(1.35, 0.08, 1, 0.03), yellow, [0.22, 2, 0]);
  for (const x of [-0.45, 0.62]) {
    for (const z of [-0.5, 0.5]) {
      addWheel(
        forklift,
        [x, 0.28, z],
        { radius: 0.28, width: 0.2, sides: 28 },
        { radius: 0.12, width: 0.22 },
      );
    }
  }
  for (const z of [-0.3, 0.3]) {
    addPart(forklift, createBox(0.1, 2, 0.1, 0.02), iron, [-0.86, 1.1, z]);
    const fork = createBox(1, 0.05, 0.13, 0.01);
    addPart(forklift, fork, cel(palette.steel), [-1.4, 0.34, z]);
  }
  for (const y of [0.5, 1.2, 2.05]) {
    addPart(forklift, createBox(0.1, 0.1, 0.75, 0.02), iron, [-0.86, y, 0]);
  }
  return forklift;
}

/** Returns the flames, whose origin is at the edge of the barrel. */
function buildFireBarrel(district: Object3D): Group {
  const barrel = addThing(district, [1.5, 0, 1.3]);
  const flames = addGroup(barrel, [0, 0.9, 0]);
  const body = createCylinder(0.42, 0.42, 1, 32);
  addPart(barrel, body, cel(palette.slate), [0, 0.5, 0]);
  for (const y of [0.1, 0.5, 0.92]) {
    const hoop = createCylinder(0.45, 0.45, 0.07, 32);
    addPart(barrel, hoop, cel("#3f4d54"), [0, y, 0]);
  }
  // Only the red one gets an outline, the others burn inside of it.
  const outerFlame = createFlame(0.42, 1.35);
  addPart(flames, outerFlame, flat(palette.red)).castShadow = false;
  const middleFlame = createFlame(0.3, 0.95);
  addDecal(flames, middleFlame, flat(palette.fire), [0, 0, 0.02]);
  const innerFlame = createFlame(0.17, 0.55);
  addDecal(flames, innerFlame, flat(palette.lampLight), [0, 0, 0.04]);
  for (const [radius, opacity] of [
    [1.75, 0.3],
    [1.1, 0.4],
  ] as const) {
    addLightOnGround(
      district,
      [1.5, 0.014 + (2 - radius) * 0.002, 1.4],
      radius,
      0.8,
      palette.fire,
      opacity,
    );
  }
  return flames;
}

function createFlame(width: number, height: number): ShapeGeometry {
  const flame = new Shape();
  flame.moveTo(-width, 0);
  const tongues = [
    [-1.25, 0.4, -0.55, 0.62],
    [-0.5, 0.4, -0.25, 0.42],
    [-0.1, 0.8, 0.15, 1],
    [0.1, 0.6, 0.45, 0.5],
    [0.6, 0.65, 0.75, 0.72],
    [1.2, 0.3, 1, 0],
  ] as const;
  for (const [bendX, bendY, x, y] of tongues) {
    flame.quadraticCurveTo(
      bendX * width,
      bendY * height,
      x * width,
      y * height,
    );
  }
  return new ShapeGeometry(flame, 16);
}

export function buildTruck(district: Object3D): void {
  const truck = addThing(district, [5.3, 0, 1.35], 0.12);
  const stripe = cel("#8c3a28");
  const glass = cel(palette.navy);
  const cargo = createBox(3.2, 1.55, 1.7, 0.05);
  addPart(truck, cargo, cel(palette.sand), [0.3, 1.25, 0]);
  addPart(truck, createBox(3.26, 0.12, 1.76, 0.02), stripe, [0.3, 0.5, 0]);
  addPart(truck, createBox(3.26, 0.3, 0.03, 0.01), stripe, [0.3, 1.5, 0.86]);
  const cab = createBox(1.1, 1.3, 1.6, 0.16);
  addPart(truck, cab, cel(palette.rust), [-1.95, 0.98, 0]);
  addPart(truck, createBox(0.75, 0.46, 0.05, 0.05), glass, [-1.98, 1.24, 0.8]);
  addPart(truck, createBox(0.05, 0.5, 1.25, 0.04), glass, [-2.49, 1.24, 0]);
  const bumper = createBox(0.12, 0.2, 1.65, 0.03);
  addPart(truck, bumper, cel(palette.iron), [-2.5, 0.42, 0]);
  for (const z of [-0.55, 0.55]) {
    const headlight = createBall(0.11, 14, 10);
    addDecal(truck, headlight, flat(palette.lampLight), [-2.5, 0.66, z]);
  }
  for (const x of [-1.9, 0.6, 1.35]) {
    for (const z of [-0.8, 0.8]) {
      addWheel(
        truck,
        [x, 0.33, z],
        { radius: 0.33, width: 0.22, sides: 30 },
        { radius: 0.14, width: 0.24 },
      );
    }
  }
}

export function buildTrafficCone(district: Object3D): void {
  const cone = addThing(district, [3.5, 0, 6.3]);
  const orange = cel("#ef5a1a");
  addPart(cone, createBox(0.5, 0.05, 0.5, 0.02), orange, [0, 0.03, 0]);
  addPart(cone, createCylinder(0.05, 0.19, 0.6, 24), orange, [0, 0.34, 0]);
  const stripe = createCylinder(0.105, 0.14, 0.15, 24);
  addPart(cone, stripe, cel(palette.bone), [0, 0.36, 0]);
}

function addPennant(
  district: Object3D,
  position: Position,
  color: string,
): void {
  const pennant = addThing(district, position);
  const pole = createCylinder(0.035, 0.035, 1.8, 10);
  addPart(pennant, pole, cel(palette.bone), [0, 0.9, 0]);
  const cloth: FlatPoint[] = [
    [0, 0],
    [0.95, 0.1],
    [0.72, -0.18],
    [0.98, -0.42],
    [0.5, -0.4],
    [0, -0.58],
  ];
  addPart(pennant, createSlab(cloth, 0.03), cel(color), [0.03, 1.75, 0]);
}
