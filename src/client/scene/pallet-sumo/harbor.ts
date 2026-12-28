import { type Object3D, Vector3 } from "three";
import { containerColors } from "../district/market.ts";
import {
  addContainer,
  addCrate,
  addLamp,
  addNeon,
  addWheel,
  createHazardStripes,
} from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addGroup, addPart, addRod, addThing } from "../ink/parts.ts";
import {
  createBox,
  createCylinder,
  createPanel,
  createSlab,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { quayY, quayZ, waterY } from "./measures.ts";

const skyWidth = 150;
const skyHeight = 60;
/** Behind the warehouses, which hide where it begins. */
const skyBottomY = -3;

/** The last light behind the city, long after midnight. */
const nightSky: Drawing = {
  width: 1500,
  height: 600,
  draw(context) {
    const { width, height } = this;
    const stripes = [
      ["#1d1730", 0],
      ["#2c1c38", 0.3],
      ["#4a2038", 0.5],
      ["#7a2c30", 0.66],
      ["#b5481f", 0.79],
      ["#e07a22", 0.89],
    ] as const;
    for (const [color, top] of stripes) {
      context.fillStyle = color;
      context.fillRect(0, top * height, width, height);
    }
    context.fillStyle = "#f3e3b0";
    context.beginPath();
    context.arc(930, 330, 34, 0, 7);
    context.fill();
    context.fillStyle = "#4a2038";
    context.beginPath();
    context.arc(946, 320, 29, 0, 7);
    context.fill();
    context.fillStyle = "#241527";
    const houses = [
      [380, 60, 74],
      [440, 44, 110],
      [500, 90, 60],
      [612, 34, 132],
      [660, 70, 84],
      [760, 100, 58],
      [842, 40, 100],
      [980, 26, 150],
      [1020, 80, 72],
      [1110, 60, 104],
    ] as const;
    for (const [left, houseWidth, houseHeight] of houses) {
      context.fillRect(left, height - houseHeight, houseWidth, houseHeight);
    }
    context.fillStyle = "#f7c62c";
    houses.forEach(([left, houseWidth, houseHeight], house) => {
      for (let light = 0; light < 4; light++) {
        const x = left + 8 + ((light * 17 + house * 5) % (houseWidth - 14));
        const y = height - houseHeight + 12 + ((light * 23) % 48);
        context.fillRect(x, y, 6, 8);
      }
    });
  },
};

/** Everything around the basin. Nothing in here moves. */
export function buildHarbor(harbor: Object3D): void {
  const sky = createPanel(skyWidth, skyHeight);
  addPart(harbor, sky, flat("#ffffff", { drawing: nightSky }), [
    0,
    skyBottomY + skyHeight / 2,
    -62,
  ]).castShadow = false;
  buildQuay(harbor);
  buildWarehouses(harbor);
  buildCrane(harbor);
  buildShip(harbor);
  const goods = addGroup(harbor, [0, quayY, quayZ - 3.4]);
  addContainer(goods, [-9.6, 0, 0], 4.6, containerColors.teal);
  addContainer(goods, [-9, 1.5, -0.1], 4.6, containerColors.red);
  addContainer(goods, [-4.2, 0, -0.6], 4.4, containerColors.orange);
  addContainer(goods, [3.6, 0, -0.5], 4.4, containerColors.purple);
  addContainer(goods, [4.1, 1.5, -0.6], 4.4, containerColors.blue);
  addContainer(goods, [9.4, 0, 0], 4.6, containerColors.red);
  addCrate(goods, [-1, 0, 1.5], 0.95, 0.2);
  addCrate(goods, [0.1, 0, 1.7], 0.8, -0.3, palette.palePlank);
  addCrate(goods, [-0.6, 0.95, 1.5], 0.7, 0.5);
  const lamps = addGroup(harbor, [0, quayY, 0]);
  addLamp(lamps, -8.6, quayZ - 1);
  addLamp(lamps, 9.4, quayZ - 1);
  buildNeonFish(harbor);
  for (const [x, z] of [
    [-8.6, -1.6],
    [9, 0.6],
  ] as const) {
    buildDolphin(harbor, x, z);
  }
}

function buildQuay(harbor: Object3D): void {
  const quay = addThing(harbor);
  const height = quayY - waterY + 1;
  const wall = createBox(60, height, 14, 0.04);
  addPart(quay, wall, cel("#6f8288"), [0, quayY - height / 2, quayZ - 7]);
  const edge = createBox(60, 0.3, 0.5, 0.03);
  addPart(quay, edge, cel(palette.concrete), [0, quayY - 0.13, quayZ + 0.02]);
  const stripes = createHazardStripes(26, 0.26, 56);
  const strip = createPanel(26, 0.26);
  addDecal(quay, strip, flat("#ffffff", { drawing: stripes }), [
    0,
    quayY - 0.13,
    quayZ + 0.28,
  ]);
  // Old tires keep the ships off.
  for (let tire = 0; tire < 7; tire++) {
    const fender = addThing(harbor, [(tire - 3) * 3.7 + 0.6, 0, quayZ]);
    const shape = { radius: 0.46, width: 0.34, sides: 24 };
    const hub = { radius: 0.2, width: 0.36 };
    addWheel(fender, [0, quayY - 0.95, 0.24], shape, hub);
    const rope = createBox(0.05, 0.7, 0.05, 0.01);
    addPart(fender, rope, cel(palette.sand), [0, quayY - 0.55, 0.3]);
  }
  for (const x of [-6.2, 2, 6.8]) {
    const bollard = addThing(harbor, [x, quayY, quayZ - 0.55]);
    const iron = cel(palette.iron);
    addPart(bollard, createCylinder(0.17, 0.22, 0.45, 18), iron, [0, 0.22, 0]);
    addPart(bollard, createCylinder(0.29, 0.24, 0.17, 18), iron, [0, 0.5, 0]);
  }
}

/** A row of gables behind the containers, with somebody still at work. */
function buildWarehouses(harbor: Object3D): void {
  for (let house = 0; house < 9; house++) {
    const width = 8;
    const warehouse = addThing(harbor, [(house - 4) * width, quayY, -22]);
    const height = 2.6 + ((house * 5) % 3) * 0.45;
    const gable: FlatPoint[] = [
      [-width / 2, 0],
      [width / 2, 0],
      [width / 2, height],
      [0, height + 1.3],
      [-width / 2, height],
    ];
    const color = house % 2 ? "#43283a" : "#553040";
    addPart(warehouse, createSlab(gable, 0.6), cel(color));
    for (const x of [-2.2, 0, 2.2]) {
      const isLit = (house * 3 + Math.round(x)) % 4 === 0;
      const paint = flat(isLit ? palette.windowLight : "#2a1828");
      const window = createPanel(1.1, 0.9);
      addDecal(warehouse, window, paint, [x, height * 0.62, 0.62]);
    }
  }
}

function buildCrane(harbor: Object3D): void {
  const crane = addThing(harbor, [0, quayY, quayZ - 7]);
  const yellow = cel(palette.acid);
  for (const x of [-7.4, 7.4]) {
    for (const z of [-1.2, 1.2]) {
      const leg = createBox(0.55, 9.4, 0.55, 0.04);
      addPart(crane, leg, yellow, [x, 4.7, z]);
    }
    addPart(crane, createBox(0.4, 0.45, 3, 0.03), yellow, [x, 4.6, 0]);
  }
  addPart(crane, createBox(21, 0.9, 1, 0.04), yellow, [0, 9.4, 0]);
  for (let stripe = 0; stripe < 12; stripe++) {
    const paint = flat(palette.ink);
    const mark: FlatPoint[] = [
      [0, -0.42],
      [0.5, -0.42],
      [0.9, 0.42],
      [0.4, 0.42],
    ];
    addPart(crane, createSlab(mark, 0.02), paint, [
      -10 + stripe * 1.7,
      9.4,
      0.51,
    ]);
  }
}

/** Only its bow looks into the picture. */
function buildShip(harbor: Object3D): void {
  const ship = addThing(harbor, [15.6, waterY, quayZ + 3.6], -0.14);
  const hull: FlatPoint[] = [
    [-4.6, 3.5],
    [-3.2, 0],
    [12, 0],
    [12, 2.9],
    [-1.6, 2.9],
  ];
  addPart(ship, createSlab(hull, 3), cel("#8c2f22"), [0, 0, -1.5]);
  addPart(ship, createBox(13, 0.26, 3.1, 0.02), cel(palette.bone), [6, 0.9, 0]);
  const anchor = cel(palette.iron);
  addPart(ship, createBox(0.12, 0.7, 0.12, 0.02), anchor, [-2.4, 1.9, 1.55]);
  addPart(ship, createBox(0.55, 0.13, 0.12, 0.02), anchor, [-2.4, 1.6, 1.55]);
  const cargo = addGroup(ship, [2.4, 2.9, 0]);
  addContainer(cargo, [0, 0, 0], 3, containerColors.blue);
  addContainer(cargo, [3.1, 0, 0], 3, containerColors.orange);
  addContainer(cargo, [0.2, 1.5, 0], 3, containerColors.teal);
}

/** Three piles that lean against each other, where ships are tied up. */
function buildDolphin(harbor: Object3D, x: number, z: number): void {
  const dolphin = addThing(harbor, [x, 0, z]);
  for (const [footX, footZ, color] of [
    [-0.55, 0.3, "#5a3a24"],
    [0.55, 0.3, "#6b4529"],
    [0, -0.5, "#4d3220"],
  ] as const) {
    const foot = new Vector3(footX, waterY - 0.6, footZ);
    const top = new Vector3(footX * 0.25, -0.1, footZ * 0.25);
    addRod(dolphin, foot, top, [0.2, 0.17], cel(color));
  }
  const cap = createCylinder(0.34, 0.36, 0.2, 18);
  addPart(dolphin, cap, cel(palette.bone), [0, -0.12, 0]);
  const rope = createCylinder(0.36, 0.36, 0.22, 18);
  addPart(dolphin, rope, cel(palette.sand), [0, -0.62, 0]);
}

/** A fish that has seen better days. Somewhere, somebody sells them. */
function buildNeonFish(harbor: Object3D): void {
  const sign = addThing(harbor, [-0.6, quayY + 3.5, quayZ - 4.2]);
  for (const x of [-1, 1]) {
    const post = createBox(0.1, 2.6, 0.1, 0.02);
    addPart(sign, post, cel("#2a1c26"), [x, -1.5, -0.1]);
  }
  const board = createBox(3, 1.5, 0.2, 0.05);
  addPart(sign, board, cel(palette.signboard));
  addNeon(
    sign,
    [
      {
        color: palette.neonBlue,
        isClosed: true,
        points: [
          [-0.95, 0],
          [-0.4, 0.38],
          [0.35, 0.22],
          [0.85, 0.42],
          [0.7, 0],
          [0.85, -0.42],
          [0.35, -0.22],
          [-0.4, -0.38],
        ],
      },
      {
        color: palette.neonOrange,
        points: [
          [-0.72, 0.18],
          [-0.52, 0],
        ],
      },
      {
        color: palette.neonOrange,
        points: [
          [-0.52, 0.18],
          [-0.72, 0],
        ],
      },
    ],
    [0, 0, 0.16],
    { radius: 0.045, segments: 90, sides: 8, tension: 0.4 },
  );
}

/** Hangs from the ceiling of the night. At its origin is the tip of the hook. */
export function buildHook(hook: Object3D): void {
  const steel = cel(palette.steel);
  const block = createBox(0.62, 0.72, 0.4, 0.06);
  addPart(hook, block, cel(palette.acid), [0, 0.98, 0]);
  const sheave = createCylinder(0.24, 0.24, 0.44, 20);
  addPart(hook, sheave, cel(palette.iron), [0, 1, 0]).rotation.x = Math.PI / 2;
  addPart(hook, createCylinder(0.07, 0.07, 0.3, 10), steel, [0, 0.52, 0]);
  const bend = [
    [0, 0.42],
    [0.17, 0.2],
    [0.12, -0.02],
    [-0.08, -0.08],
    [-0.21, 0.08],
  ].map(([x = 0, y = 0]) => new Vector3(x, y, 0));
  const curve = createTube(bend, { radius: 0.065, segments: 18, sides: 8 });
  addPart(hook, curve, steel);
  for (const side of [-1, 1]) {
    const rope = createCylinder(0.03, 0.03, 12, 6);
    addPart(hook, rope, cel(palette.ink), [side * 0.2, 7.3, 0]);
  }
}

/** A buoy that nobody has ever tied up properly. */
export function buildBuoy(buoy: Object3D): void {
  addPart(buoy, createCylinder(0.34, 0.5, 0.42, 20), cel(palette.red));
  const stripe = createCylinder(0.22, 0.33, 0.34, 20);
  addPart(buoy, stripe, cel(palette.bone), [0, 0.38, 0]);
  const tip = createCylinder(0.09, 0.21, 0.36, 16);
  addPart(buoy, tip, cel(palette.red), [0, 0.72, 0]);
  addDecal(
    buoy,
    createCylinder(0.1, 0.1, 0.14, 12),
    flat("#ffb14a"),
    [0, 0.97, 0],
  );
}
