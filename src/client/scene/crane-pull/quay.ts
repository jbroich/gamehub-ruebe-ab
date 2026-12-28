import type { Object3D } from "three";
import {
  addContainer,
  addLamp,
  createHazardStripes,
} from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import {
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { addCrate } from "../district/props.ts";
import { beamY, beamZ, seaZ } from "./measures.ts";

const steel = "#e0b51a";
const legX = 7.35;

/** The quay of the port at the end of a shift, and the crane above it. */
export function buildQuay(quay: Object3D): void {
  buildSky(quay);
  buildGround(quay);
  buildCrane(quay);
  addContainer(quay, [-7.4, 0, -3.6], 4.4, ["#2c6f8c", "#1f5268"]);
  addContainer(quay, [-8, 1.5, -3.6], 4.2, ["#c9402a", "#8f2a1c"]);
  addContainer(quay, [7.2, 0, -3.6], 4.4, ["#c9702a", "#93501d"]);
  addContainer(quay, [8.2, 1.5, -3.6], 4.2, ["#5c8a3c", "#41662a"]);
  addLamp(quay, -9.4, 0.4);
  addLamp(quay, 9.4, 0.4);
  for (const [x, z, size, turn] of [
    [-4.2, -3.3, 0.9, 0.2],
    [4.4, -3.4, 0.95, -0.25],
    [8.4, 1.8, 1, 0.3],
    [-8.5, 1.9, 1, -0.2],
  ] as const) {
    addCrate(quay, [x, 0, z], size, turn);
  }
}

/** The same evening as on the board, in hard stripes. */
function buildSky(quay: Object3D): void {
  const bands = [
    ["#5a1f33", 14, 7.4],
    ["#8f2a24", 7.6, 5],
    ["#c94a1e", 5.1, 3.1],
    ["#ef8a24", 3.2, -1],
  ] as const;
  for (const [color, top, bottom] of bands) {
    const band = createPanel(70, top - bottom);
    addDecal(quay, band, flat(color), [0, (top + bottom) / 2, -20]);
  }
  const water = createPanel(70, 14);
  layDown(addDecal(quay, water, flat("#1f5068"), [0, -0.35, seaZ - 7]));
  const random = createRandom(4);
  for (let glint = 0; glint < 14; glint++) {
    const line = createPanel(random.between(0.6, 2.2), 0.09);
    layDown(
      addDecal(quay, line, flat("#d9702a"), [
        random.between(-14, 14),
        -0.34,
        random.between(-17, seaZ - 1.5),
      ]),
    );
  }
  // Cranes and roofs on the other side
  const dark = flat("#3d1a2c");
  for (const [x, width, height] of [
    [-15, 7, 1.7],
    [-9.5, 3.2, 2.6],
    [-2.5, 5, 1.2],
    [4.2, 2.2, 2.9],
    [9, 5.4, 1.5],
    [15, 4, 2.2],
  ] as const) {
    const roof = createPanel(width, height);
    addDecal(quay, roof, dark, [x, height / 2 - 0.4, -19.5]);
  }
  const arm: FlatPoint[] = [
    [-0.14, 0],
    [0.14, 0],
    [0.14, 5.2],
    [4.4, 6.3],
    [4.4, 6.5],
    [-1.7, 5.7],
    [-1.7, 5.3],
    [-0.14, 5.1],
  ];
  for (const [x, side] of [
    [-12.4, 1],
    [12.8, -1],
  ] as const) {
    const crane = createCutout(arm);
    addDecal(quay, crane, dark, [x, 0, -19.4]).scale.x = side;
  }
}

function buildGround(quay: Object3D): void {
  const slab = createBox(60, 0.6, 24, 0.02);
  addPart(quay, slab, cel("#4c7672"), [0, -0.3, seaZ + 12]);
  const joint = flat("#3c625f");
  for (let line = -5; line <= 5; line++) {
    const across = createPanel(0.05, 16);
    layDown(addDecal(quay, across, joint, [line * 2.4 + 1.2, 0.004, 3]));
  }
  for (const z of [-2.4, 1.9]) {
    const along = createPanel(34, 0.05);
    layDown(addDecal(quay, along, joint, [0, 0.004, z]));
  }
  const edge = createHazardStripes(30, 0.4, 46);
  const line = createPanel(30, 0.4);
  const paint = flat("#ffffff", { drawing: edge });
  layDown(addDecal(quay, line, paint, [0, 0.008, seaZ + 0.35]));
  for (const x of [-5.4, 0, 5.4]) {
    const bollard = addThing(quay, [x, 0, seaZ + 0.9]);
    const iron = cel("#2f2a38");
    addPart(bollard, createCylinder(0.16, 0.22, 0.5, 16), iron, [0, 0.25, 0]);
    addPart(bollard, createCylinder(0.3, 0.26, 0.14, 16), iron, [0, 0.55, 0]);
  }
  // Puddles, because it always has just stopped raining.
  const random = createRandom(23);
  for (const [x, z, size] of [
    [-5.2, 2.7, 1],
    [1.2, 3, 0.8],
    [5.9, 2.4, 1.1],
  ] as const) {
    const corners: FlatPoint[] = Array.from({ length: 11 }, (_, corner) => {
      const angle = (corner / 11) * Math.PI * 2;
      const reach = random.between(0.55, 0.95) * size;
      return [Math.cos(angle) * reach * 1.7, Math.sin(angle) * reach * 0.7];
    });
    const puddle = createCutout(corners);
    layDown(addDecal(quay, puddle, flat("#35606b"), [x, 0.01, z]));
  }
}

/** Two legs and a beam as wide as the picture. */
function buildCrane(quay: Object3D): void {
  const crane = addThing(quay);
  const yellow = cel(steel);
  const dark = cel(palette.rubber);
  const beam = createBox(2 * legX + 0.7, 0.62, 0.72, 0.03);
  addPart(crane, beam, yellow, [0, beamY + 0.45, beamZ]);
  const stripes = createHazardStripes(2 * legX + 0.4, 0.34, 30);
  const paint = cel("#ffffff", { drawing: stripes });
  const face = createPanel(2 * legX + 0.4, 0.34);
  addDecal(crane, face, paint, [0, beamY + 0.45, beamZ + 0.37]);
  for (const side of [-1, 1]) {
    for (const depth of [-1.1, 0.75]) {
      const leg = createBox(0.36, beamY + 0.3, 0.36, 0.03);
      const part = addPart(crane, leg, yellow, [
        side * legX,
        (beamY + 0.3) / 2,
        beamZ + depth,
      ]);
      part.rotation.x = depth > 0 ? -0.1 : 0.1;
    }
    for (const height of [1.7, 3.6]) {
      const brace = createBox(0.2, 0.22, 1.9, 0.02);
      const place = [side * legX, height, beamZ - 0.15] as const;
      addPart(crane, brace, yellow, place);
    }
    const foot = createBox(0.8, 0.34, 2.9, 0.05);
    addPart(crane, foot, dark, [side * legX, 0.17, beamZ - 0.15]);
  }
  // The cabin, in which nobody has been seen for years.
  const cabin = createBox(1.5, 1.05, 1.1, 0.06);
  addPart(crane, cabin, cel(palette.rust), [0, beamY + 1.25, beamZ - 0.1]);
  for (const x of [-0.34, 0.34]) {
    const window = createPanel(0.52, 0.5);
    addDecal(crane, window, flat(palette.windowLight), [
      x,
      beamY + 1.32,
      beamZ + 0.46,
    ]);
  }
  const roof: FlatPoint[] = [
    [-0.9, 0],
    [0.9, 0],
    [0.7, 0.22],
    [-0.7, 0.22],
  ];
  const lid = createSlab(roof, 1.25);
  addPart(crane, lid, dark, [0, beamY + 1.77, beamZ - 0.72]);
}
