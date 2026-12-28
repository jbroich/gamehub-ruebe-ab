import { type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  addThing,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";

export function buildScrapyard(district: Object3D): void {
  // Wrecks at the same place lie on top of each other.
  addWreck(district, [14, 0, 13.7], 0.1, "#8c5a34");
  addWreck(district, [14.1, 0.72, 13.7], -0.12, "#5f7a80");
  addWreck(district, [18, 0, 13.6], -0.08, "#a8442a");
  addWreck(district, [18, 0.72, 13.55], 0.15, "#7a8a3f");
  addWreck(district, [18.1, 1.44, 13.6], -0.05, "#c48a2e");
  addWreck(district, [22.4, 0, 13.5], 0.12, "#56708c");
  addWreck(district, [22.3, 0.72, 13.5], -0.1, "#9a4a30");
  addWreck(district, [14.4, 0, 19.7], 0.25, "#6b7a5a");
  addTires(district, 12.1, 14, 4);
  addTires(district, 15.9, 13.6, 5);
  addTires(district, 20.2, 13.5, 3);
  addTires(district, 24.1, 18.2, 4);
  addTires(district, 17.8, 19.4, 3);
  addTires(district, 18.7, 19.6, 2);
  addTires(district, 26.4, 18.6, 5);
  buildMagnetCrane(district);
}

export function addWreck(
  district: Object3D,
  position: Position,
  turn: number,
  color: string,
): void {
  const wreck = addThing(district, position, turn);
  addPart(wreck, createBox(2.4, 0.42, 1.15, 0.08), cel(color), [0, 0.42, 0]);
  const roof = createBox(1.25, 0.34, 1, 0.1);
  addPart(wreck, roof, cel(color), [-0.1, 0.76, 0]).rotation.z = 0.07;
  const window = createPanel(0.95, 0.2);
  addDecal(wreck, window, flat("#1c2a34"), [-0.1, 0.77, 0.53]);
  const bumper = createBox(0.1, 0.12, 1, 0.02);
  addPart(wreck, bumper, cel(palette.steel), [1.22, 0.3, 0]);
  // The other headlight is broken.
  const headlight = createBall(0.1, 10, 8);
  addDecal(wreck, headlight, flat(palette.bone), [1.2, 0.47, 0.36]);
  const hood = createBox(0.7, 0.05, 0.9, 0.02);
  addPart(wreck, hood, cel("#5a3a22"), [0.75, 0.65, 0.05]).rotation.z = -0.18;
}

export function addTires(
  district: Object3D,
  x: number,
  z: number,
  count: number,
): void {
  const pile = addThing(district, [x, 0, z]);
  for (let tire = 0; tire < count; tire++) {
    const color = tire % 2 ? "#2a2530" : "#1f1a24";
    const part = addPart(pile, createRing(0.32, 0.15, 10), cel(color), [
      ((tire % 3) - 1) * 0.07,
      0.15 + tire * 0.27,
      (tire % 2) * 0.06,
    ]);
    part.rotation.x = Math.PI / 2;
  }
}

function buildMagnetCrane(district: Object3D): void {
  const crane = addThing(district, [20.4, 0, 14.9]);
  crane.scale.setScalar(0.8);
  const yellow = cel(palette.acid);
  const chassis = createBox(1.7, 0.5, 1.4, 0.1);
  addPart(crane, chassis, cel(palette.rubber), [0, 0.25, 0]);
  addPart(crane, createBox(1.3, 0.95, 1.1, 0.1), yellow, [0, 0.98, 0]);
  const window = createBox(0.6, 0.5, 0.05, 0.04);
  addPart(crane, window, cel(palette.navy), [-0.2, 1.15, 0.56]);
  const foot = new Vector3(0.3, 1.4, 0);
  const elbow = new Vector3(1.6, 3.5, 0);
  const tip = new Vector3(2.7, 3, 0);
  addRod(crane, foot, elbow, [0.13, 0.1], yellow);
  addRod(crane, elbow, tip, [0.1, 0.08], yellow);
  addRod(crane, tip, new Vector3(2.7, 1.95, 0), 0.025, cel(palette.ink));
  const magnet = createCylinder(0.5, 0.55, 0.24, 28);
  addPart(crane, magnet, cel(palette.slate), [2.7, 1.85, 0]);
  for (let scrap = 0; scrap < 4; scrap++) {
    const piece = createBox(0.3, 0.07, 0.2, 0.02);
    const part = addPart(crane, piece, cel(palette.steel), [
      2.45 + scrap * 0.17,
      1.66 - (scrap % 2) * 0.08,
      (scrap % 2) * 0.2 - 0.1,
    ]);
    part.rotation.z = scrap;
  }
}
