import { type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRodDecal,
  addThing,
  type Position,
} from "../ink/parts.ts";
import {
  createBox,
  createCone,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";

export function buildColdStore(district: Object3D): void {
  const store = addThing(district, [-18.7, 0, -5.4]);
  addPart(store, createBox(11.6, 3.9, 3, 0.04), cel("#a9c6cf"), [0, 1.95, 0]);
  addPart(store, createBox(12, 0.24, 3.3, 0.03), cel("#4d7686"), [0, 3.95, 0]);
  for (let rib = 0; rib < 12; rib++) {
    addPart(store, createBox(0.12, 3.7, 0.08, 0.02), cel("#86a9b5"), [
      -5.4 + rib * 0.98,
      1.95,
      1.52,
    ]);
  }
  addDoor(store, -3.6, false);
  addDoor(store, 0, true);
  addDoor(store, 3.6, false);
  addIcicles(store);
  for (const x of [-22.5, -19.9, -17.3]) addFan(district, x);
  buildSnowflakeSign(district);
  addIceBlock(district, [-22.8, 0, -0.6], 0.95, 0.2);
  addIceBlock(district, [-21.6, 0, -1.4], 0.9, -0.1);
  addIceBlock(district, [-22.3, 0.95, -1], 0.85, 0.35);
  addIceBlock(district, [-12.9, 0, -0.4], 0.9, -0.2);
  addIceBlock(district, [-17.4, 0, 2.55], 0.8, 0.15);
  addIceBlock(district, [-18.5, 0, 2.75], 0.65, -0.3);
}

function addDoor(store: Object3D, x: number, isOpen: boolean): void {
  const frame = createBox(2.3, 2.7, 0.16, 0.04);
  addPart(store, frame, cel("#3f6474"), [x, 1.35, 1.58]);
  if (isOpen) {
    const cold = createPanel(1.9, 2.4);
    addDecal(store, cold, flat("#bff3ff"), [x, 1.22, 1.67]);
    const mist = createPanel(1.9, 0.6);
    addDecal(store, mist, flat("#f4ffff"), [x, 0.32, 1.675]);
    return;
  }
  const door = createBox(1.95, 2.4, 0.1, 0.03);
  addPart(store, door, cel("#d9e6e4"), [x, 1.25, 1.66]);
  const handle = createBox(0.1, 0.7, 0.12, 0.02);
  addPart(store, handle, cel(palette.red), [x + 0.7, 1.25, 1.74]);
}

function addIcicles(store: Object3D): void {
  for (let icicle = 0; icicle < 40; icicle++) {
    // Mixes short and long ones without any visible pattern.
    const length = 0.22 + ((icicle * 37) % 11) * 0.045;
    const part = addPart(store, createCone(0.07, length, 6), cel("#e4fbff"), [
      -5.85 + icicle * 0.3,
      3.83 - length / 2,
      1.62,
    ]);
    part.rotation.x = Math.PI;
  }
}

function addFan(district: Object3D, x: number): void {
  const fan = addThing(district, [x, 4.05, -5.2]);
  const housing = createCylinder(0.8, 0.8, 0.55, 32);
  addPart(fan, housing, cel("#6f98a8"), [0, 0.27, 0]);
  const opening = createCylinder(0.66, 0.66, 0.04, 32);
  addPart(fan, opening, cel("#1c2a34"), [0, 0.55, 0]);
  for (let blade = 0; blade < 4; blade++) {
    const angle = blade * 1.571;
    const shape = createBox(0.62, 0.04, 0.2, 0.01);
    const part = addPart(fan, shape, cel(palette.bone), [
      Math.cos(angle) * 0.32,
      0.6,
      Math.sin(angle) * 0.32,
    ]);
    part.rotation.y = -angle;
  }
}

function buildSnowflakeSign(district: Object3D): void {
  const sign = addThing(district, [-15, 4.55, -4.6]);
  const board = createBox(1.7, 1.6, 0.2, 0.05);
  addPart(sign, board, cel(palette.signboard), [0, 0.55, 0]);
  const center = new Vector3(0, 0.55, 0.15);
  for (let arm = 0; arm < 3; arm++) {
    const angle = arm * 1.047;
    const reach = new Vector3(Math.cos(angle), Math.sin(angle), 0);
    addRodDecal(
      sign,
      center.clone().addScaledVector(reach, -0.55),
      center.clone().addScaledVector(reach, 0.55),
      0.045,
      flat(palette.neonBlue),
    );
  }
}

function addIceBlock(
  district: Object3D,
  position: Position,
  size: number,
  turn: number,
): void {
  const block = addThing(district, position, turn);
  const shape = createBox(size * 1.4, size, size, 0.06);
  addPart(block, shape, cel("#bfeef7"), [0, size / 2, 0]);
  const longGlint = createPanel(size * 0.5, 0.06);
  addDecal(block, longGlint, flat("#ffffff"), [
    -size * 0.3,
    size * 0.74,
    size * 0.506,
  ]);
  const shortGlint = createPanel(size * 0.25, 0.06);
  addDecal(block, shortGlint, flat("#ffffff"), [
    -size * 0.2,
    size * 0.58,
    size * 0.506,
  ]);
}
