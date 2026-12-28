import type { Object3D } from "three";
import { addCrate, addLightOnGround } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { wallZ } from "./measures.ts";

const brickColor = "#6b2f33";
const pillarColor = "#833c36";
const nicheZ = wallZ - 1.3;

/** The vaults below the market, where the vinegar gets old. */
export function buildCellar(cellar: Object3D): void {
  addFloor(cellar);
  addVaults(cellar);
  for (const x of [-7.2, -3.6, 0, 3.6, 7.2]) addCask(cellar, x);
  addLamp(cellar, [0, 5.35, 0.2], 2.6);
  addLamp(cellar, [-6.2, 4.7, -1.8], 1.7);
  addLamp(cellar, [6.2, 4.7, -1.8], 1.7);
  addLeftovers(cellar);
}

function addFloor(cellar: Object3D): void {
  const floor = createPanel(40, 24);
  layDown(addPart(cellar, floor, cel("#43404f"), [0, 0, 4]));
  const joint = flat("#282433");
  for (const z of [-3.1, -1.4, 0.5, 2.6, 5.1]) {
    layDown(addDecal(cellar, createPanel(40, 0.04), joint, [0, 0.004, z]));
  }
  const { between } = createRandom(31);
  for (const [from, to] of [
    [-3.1, -1.4],
    [-1.4, 0.5],
    [0.5, 2.6],
    [2.6, 5.1],
  ] as const) {
    for (let x = -11 + between(0, 1.4); x < 11; x += between(1.7, 2.6)) {
      const line = createPanel(0.04, to - from);
      const middle = (from + to) / 2;
      layDown(addDecal(cellar, line, joint, [x, 0.004, middle]));
    }
  }
  const puddle = createCylinder(1.15, 1.15, 0.004, 30);
  const water = addDecal(cellar, puddle, flat("#26364a"), [3.9, 0.006, 2]);
  water.scale.z = 0.42;
}

/** From the middle of an arch to its side, and up to where it begins. */
const archRadius = 1.42;
const archBase = 1.35;
const vaultWidth = 3.6;
const wallHeight = 7.4;

/** A wall with five arches in it, and the dark behind them. */
function addVaults(cellar: Object3D): void {
  const back = createPanel(40, 9);
  addPart(cellar, back, cel("#2f1a28"), [0, 4.4, nicheZ]);
  const wall = addThing(cellar, [0, 0, wallZ - 0.5]);
  for (let vault = -2; vault <= 2; vault++) {
    const x = vault * vaultWidth;
    const outline: FlatPoint[] = [
      [x - vaultWidth / 2, wallHeight],
      [x - vaultWidth / 2, 0],
      [x - archRadius, 0],
    ];
    const steps = 14;
    for (let step = 0; step <= steps; step++) {
      const angle = Math.PI - (step / steps) * Math.PI;
      outline.push([
        x + archRadius * Math.cos(angle),
        archBase + archRadius * Math.sin(angle),
      ]);
    }
    outline.push(
      [x + archRadius, 0],
      [x + vaultWidth / 2, 0],
      [x + vaultWidth / 2, wallHeight],
    );
    addPart(wall, createSlab(outline, 0.5), cel(brickColor));
    addArchStones(wall, x);
  }
  addBricks(wall);
  for (let pillar = -2.5; pillar <= 2.5; pillar++) {
    const x = pillar * vaultWidth;
    const shaft = createBlock(0.5, archBase + 0.1, 0.3);
    const place = [x, archBase / 2, wallZ + 0.1] as const;
    const base = addThing(cellar);
    addPart(base, shaft, cel(pillarColor), place);
    const foot = createBox(0.68, 0.26, 0.46, 0.03);
    addPart(base, foot, cel("#5d4a55"), [x, 0.13, wallZ + 0.14]);
    const head = createBox(0.68, 0.2, 0.46, 0.03);
    addPart(base, head, cel("#5d4a55"), [x, archBase + 0.1, wallZ + 0.14]);
  }
  const beam = createBox(40, 0.42, 0.6, 0.04);
  addPart(cellar, beam, cel("#3a2430"), [0, 5.05, wallZ + 0.2]);
}

function addArchStones(wall: Object3D, x: number): void {
  const count = 9;
  for (let stone = 0; stone < count; stone++) {
    const angle = Math.PI * ((stone + 0.5) / count);
    const reach = archRadius + 0.14;
    const block = createBlock(0.3, 0.42, 0.12);
    const color = stone % 2 ? "#95473d" : pillarColor;
    const part = addPart(wall, block, cel(color), [
      x + reach * Math.cos(angle),
      archBase + reach * Math.sin(angle),
      0.52,
    ]);
    part.rotation.z = angle;
  }
}

/** Only some of them show, as in every old wall with plaster on it. */
function addBricks(wall: Object3D): void {
  const { between } = createRandom(12);
  const paint = flat("#4c2029");
  for (let brick = 0; brick < 90; brick++) {
    const y = 3.05 + Math.floor(between(0, 9)) * 0.21;
    const x = between(-9.6, 9.6);
    const line = createPanel(between(0.2, 0.46), 0.035);
    addDecal(wall, line, paint, [x, y, 0.505]);
  }
}

/** Larger than everybody here together. */
function addCask(cellar: Object3D, x: number): void {
  const cask = addThing(cellar, [x, 1.36, nicheZ + 0.8]);
  const radius = 1.18;
  const lay = (size: number, length: number, color: string, z: number) => {
    const part = createCylinder(size, size, length, 36);
    addPart(cask, part, cel(color), [0, 0, z]).rotation.x = Math.PI / 2;
  };
  lay(radius, 1.2, "#5e3c22", -0.2);
  lay(radius + 0.03, 0.12, palette.iron, 0.36);
  lay(radius - 0.12, 0.06, "#8a5a2e", 0.42);
  for (let stave = -4; stave <= 4; stave++) {
    const place = stave * 0.23;
    const length = 2 * Math.sqrt((radius - 0.14) ** 2 - place ** 2);
    const line = createPanel(0.025, length);
    addDecal(cask, line, flat("#4a2c18"), [place, 0, 0.456]);
  }
  const bar = createBlock(1.86, 0.2, 0.07);
  addPart(cask, bar, cel("#6f4524"), [0, 0.06, 0.48]);
  const tap = createCylinder(0.05, 0.05, 0.3, 10);
  const brass = cel("#d9a032");
  addPart(cask, tap, brass, [0, -0.62, 0.58]).rotation.x = Math.PI / 2;
  addPart(cask, createBlock(0.2, 0.05, 0.05), brass, [0, -0.53, 0.66]);
  const cradle = createBlock(2, 0.26, 0.5);
  addPart(cellar, cradle, cel("#3f2a1e"), [x, 0.13, nicheZ + 1]);
}

/** Hangs from the vault, with a cone of light down to the floor. */
function addLamp(cellar: Object3D, [x, y, z]: Position, reach: number): void {
  const lamp = addThing(cellar, [x, y, z]);
  const iron = cel("#241a28");
  addPart(lamp, createCylinder(0.02, 0.02, 4, 6), iron, [0, 2.2, 0]);
  addPart(lamp, createCylinder(0.12, 0.56, 0.38, 24), iron);
  addDecal(
    lamp,
    createBall(0.19, 16, 10),
    flat(palette.lampCore),
    [0, -0.18, 0],
  );
  const height = y - 0.18;
  const cone: FlatPoint[] = [
    [-0.46, 0],
    [0.46, 0],
    [reach, -height],
    [-reach, -height],
  ];
  const light = flat(palette.lampLight, { opacity: 0.13 });
  // Behind the stack, so that nothing in front of it gets pale.
  addDecal(cellar, createCutout(cone), light, [x, height, z - 1.1]);
  const pool: Position = [x, 0.012, z];
  addLightOnGround(cellar, pool, reach, 0.55, palette.lampLight, 0.24);
}

/** What else is down here. */
function addLeftovers(cellar: Object3D): void {
  for (const [x, y, z, size, turn] of [
    [-5.3, 0, -2.7, 0.95, 0.25],
    [-6.4, 0, -2.5, 0.95, -0.15],
    [-5.8, 0.95, -2.6, 0.8, 0.5],
    [5.6, 0, -2.6, 1, -0.3],
  ] as const) {
    addCrate(cellar, [x, y, z], size, turn);
  }
  for (const [x, z] of [
    [6.5, -1.9],
    [4.75, -2.3],
  ] as const) {
    const sack = addThing(cellar, [x, 0, z], x);
    const cloth = cel("#a98f63");
    const body = addPart(sack, createBall(0.46, 18, 12), cloth, [0, 0.42, 0]);
    body.scale.set(1, 1.02, 0.8);
    const knot = createCylinder(0.17, 0.1, 0.2, 12);
    addPart(sack, knot, cloth, [0, 0.93, 0]);
    const cord = createCylinder(0.12, 0.12, 0.05, 12);
    addPart(sack, cord, cel(palette.darkRust), [0, 0.85, 0]);
  }
}
