import { type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addRod, addThing, layDown } from "../ink/parts.ts";
import {
  createBox,
  createCylinder,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { containerColors } from "./market.ts";
import { addContainer, addPlankway } from "./props.ts";

export function buildPort(district: Object3D): void {
  const basin = createPanel(60, 6);
  layDown(addDecal(district, basin, cel(palette.water), [41.6, 0.004, -9.4]));
  buildShip(district);
  buildGantryCrane(district);
  addContainer(district, [16.9, 0, -1.8], 4, containerColors.orange);
  addContainer(district, [22.3, 0, -1.9], 4.2, containerColors.blue);
  addContainer(district, [22.3, 1.5, -1.9], 4.2, containerColors.red);
  addPlankway(district, [12.3, 0.02, -1.7], [14.9, 1.5, -1.8], 1.25, 9);
  addPlankway(district, [18.8, 1.5, -1.8], [20.3, 3, -1.9], 1.2, 7);
  addPlankway(district, [24.3, 3, -1.9], [26.2, 0.02, 0.9], 1.2, 11);
}

function buildShip(district: Object3D): void {
  const ship = addThing(district, [21.5, 0, -10.6]);
  const bone = cel(palette.bone);
  const hull: FlatPoint[] = [
    [-10, 2.6],
    [-8.6, -0.2],
    [9, -0.2],
    [11.5, 3.3],
    [9.6, 2.7],
  ];
  addPart(ship, createSlab(hull, 3), cel("#8c2f22"), [0, 0, -1.5]);
  addPart(ship, createBox(17.6, 0.2, 3.05, 0.02), bone, [-0.2, 1.35, 0.02]);
  addPart(ship, createBox(3.4, 2.4, 2.2, 0.08), bone, [-7, 3.8, 0]);
  const bridge = createBox(2.6, 1, 1.8, 0.06);
  addPart(ship, bridge, cel(palette.sand), [-7, 5.4, 0]);
  for (let window = 0; window < 4; window++) {
    addDecal(ship, createPanel(0.45, 0.4), flat(palette.windowLight), [
      -8.2 + window * 0.8,
      4.1,
      1.12,
    ]);
  }
  const funnel = createCylinder(0.45, 0.5, 1.6, 24);
  addPart(ship, funnel, cel(palette.red), [-5.6, 5.9, -0.3]);

  const lowerCargo = [
    palette.blue,
    palette.orange,
    palette.leaf,
    palette.purple,
    palette.rust,
  ];
  lowerCargo.forEach((color, position) => {
    addPart(ship, createBox(2.3, 1.2, 2, 0.03), cel(color), [
      -3.6 + position * 2.45,
      3.25 + (position % 2) * 0.02,
      0,
    ]);
  });
  const upperCargo = [palette.sand, palette.teal, palette.rust];
  upperCargo.forEach((color, position) => {
    const x = -2.4 + position * 2.6;
    addPart(ship, createBox(2.3, 1.2, 2, 0.03), cel(color), [x, 4.47, 0]);
  });
}

function buildGantryCrane(district: Object3D): void {
  const crane = addThing(district, [0, 0, -5.4]);
  const yellow = cel(palette.acid);
  const ink = cel(palette.ink);
  for (const x of [13.2, 26.6]) {
    for (const z of [-1, 1]) {
      addPart(crane, createBox(0.34, 6.6, 0.34, 0.03), yellow, [x, 3.3, z]);
    }
    addPart(crane, createBox(0.26, 0.3, 2.2, 0.03), yellow, [x, 3.4, 0]);
    const foot = createBox(0.8, 0.3, 2.7, 0.05);
    addPart(crane, foot, cel(palette.rubber), [x, 0.15, 0]);
  }
  addPart(crane, createBox(16.4, 0.55, 0.6, 0.03), yellow, [19.9, 6.7, 0]);
  for (let stripe = 0; stripe < 14; stripe++) {
    addDecal(crane, createPanel(0.3, 0.5), flat(palette.ink), [
      12.6 + stripe * 1.12,
      6.7,
      0.305,
    ]);
  }
  const trolley = createBox(1.3, 0.7, 1, 0.08);
  addPart(crane, trolley, cel(palette.rust), [22.4, 6.1, 0]);
  for (const side of [-0.8, 0.8]) {
    const top = new Vector3(22.4 + side * 0.4, 5.8, 0);
    addRod(crane, top, new Vector3(22.4 + side, 4.9, 0), 0.03, ink);
  }
  addContainer(district, [22.4, 3.4, -5.4], 3, containerColors.purple);
}
