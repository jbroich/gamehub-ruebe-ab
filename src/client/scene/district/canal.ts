import { type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addRod, addThing, layDown } from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createDisc,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { plankColorOf } from "./props.ts";

/** Bridges run along z, the pads in `map.ts` follow their arch. */
const bridge = { back: 6.75, length: 6.1, height: 0.6, width: 2.15 };

export function buildCanal(district: Object3D): void {
  const water = createPanel(130, 5.6);
  layDown(addPart(district, water, cel(palette.water), [0, -0.95, 9.8]));
  buildQuay(district);
  addReflections(district);
  for (const x of [-15.4, 6.4, 18.6]) addDrain(district, x);
  for (const x of [-24.7, 1, 25.3]) addBridge(district, x);
  addBarge(district, -12.6, "#8c3a28", [palette.leaf, palette.darkLeaf]);
  addBarge(district, 13.2, palette.navy, [palette.orange, palette.darkOrange]);
}

function buildQuay(district: Object3D): void {
  const quay = addThing(district);
  for (let block = 0; block < 22; block++) {
    const x = -52.5 + block * 5;
    const wall = createBox(4.96, 1.3, 0.5, 0.03);
    const wallColor = block % 2 ? "#7d9690" : "#73897f";
    addPart(quay, wall, cel(wallColor), [x, -0.62, 7.1]);
    for (const z of [7.08, 12.5]) {
      const edge = createBox(4.96, 0.16, 0.62, 0.03);
      addPart(quay, edge, cel(palette.concrete), [x, 0.02, z]);
    }
  }
}

/** Short stripes of light on the water. */
function addReflections(district: Object3D): void {
  const random = createRandom(17);
  // Most of them are blue, because the same color is in the list twice.
  const colors = ["#3b7a94", "#3b7a94", palette.sunset, palette.windowLight];
  for (let stripe = 0; stripe < 90; stripe++) {
    const shape = createPanel(random.between(0.5, 2.2), 0.07);
    const color = random.pick(colors);
    const [x, z] = [random.between(-34, 34), random.between(7.7, 12)];
    layDown(addDecal(district, shape, flat(color), [x, -0.93, z]));
  }
}

function addDrain(district: Object3D, x: number): void {
  const drain = addThing(district, [x, -0.35, 7.35]);
  const pipe = createCylinder(0.42, 0.42, 0.5, 24);
  addPart(drain, pipe, cel(palette.slate)).rotation.x = Math.PI / 2;
  const hole = createDisc(0.32, 24);
  addDecal(drain, hole, flat(palette.ink), [0, 0, 0.26]);
  const slime = createBox(0.42, 0.5, 0.05, 0.02);
  addPart(drain, slime, cel("#8fb63f"), [0, -0.38, 0.2]);
}

/** From -1 at one end of the bridge to 1 at the other one */
const shareAt = (z: number) => ((z - bridge.back) / bridge.length) * 2 - 1;

/** Height of the bridge above the street. In the middle it is almost flat. */
function archAt(z: number): number {
  return bridge.height * (1 - shareAt(z) ** 4);
}

function addBridge(district: Object3D, x: number): void {
  const thing = addThing(district, [x, 0, 0]);
  const boardCount = 17;
  for (let board = 0; board < boardCount; board++) {
    const progress = (board + 0.5) / boardCount;
    const z = bridge.back + progress * bridge.length;
    const shape = createBox(bridge.width, 0.1, 0.36, 0.02);
    const share = shareAt(z);
    const slope = (-8 * bridge.height * share ** 3) / bridge.length;
    const part = addPart(thing, shape, cel(plankColorOf(board)), [
      0,
      archAt(z) - 0.02,
      z,
    ]);
    part.rotation.x = -Math.atan(slope);
  }
  for (const side of [-1, 1]) {
    const railing = [6.85, 8.3, 9.8, 11.3, 12.75].map(
      (z) => new Vector3(side * bridge.width * 0.52, archAt(z) + 0.62, z),
    );
    railing.forEach((point, position) => {
      const post = createBox(0.11, 0.75, 0.11, 0.02);
      addPart(thing, post, cel(palette.iron), [
        point.x,
        point.y - 0.3,
        point.z,
      ]);
      const next = railing[position + 1];
      if (next) addRod(thing, point, next, 0.045, cel(palette.red));
    });
  }
}

function addBarge(
  district: Object3D,
  x: number,
  color: string,
  load: readonly [string, string],
): void {
  const barge = addThing(district, [x, -0.9, 9.9]);
  const hull: FlatPoint[] = [
    [-3, 0.75],
    [-2.4, 0],
    [2.2, 0],
    [3.2, 0.85],
    [2.5, 0.7],
    [-2.6, 0.62],
  ];
  addPart(barge, createSlab(hull, 1.9), cel(color), [0, 0, -0.95]);
  const cabin = createBox(1.2, 0.95, 1.4, 0.08);
  addPart(barge, cabin, cel(palette.bone), [-1.7, 1.1, 0]);
  const roof = createBox(1.4, 0.12, 1.6, 0.03);
  addPart(barge, roof, cel(palette.iron), [-1.7, 1.62, 0]);
  const window = createPanel(0.5, 0.4);
  addDecal(barge, window, flat(palette.windowLight), [-1.7, 1.2, 0.71]);
  for (let piece = 0; piece < 5; piece++) {
    addPart(barge, createBall(0.36, 18, 12), cel(load[piece % 2 ? 1 : 0]), [
      -0.4 + piece * 0.52,
      0.82 + (piece % 2) * 0.22,
      ((piece % 3) - 1) * 0.4,
    ]);
  }
}
