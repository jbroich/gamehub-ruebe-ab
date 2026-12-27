import { type Object3D, Vector3 } from "three";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart } from "../ink/parts.ts";
import {
  createBall,
  createCone,
  createCylinder,
  createTube,
} from "../shapes/geometries.ts";
import type { FigureDesign } from "./design.ts";
import { paintZunderFace } from "./faces/zunder.ts";
import { zunderTemperament } from "./temperaments/zunder.ts";

/** Zunder, the chili: thin, quick and always ready to box. */
export const zunder: FigureDesign = {
  size: 0.95,
  stance: {
    leftArm: [
      [0.8, -0.75, 0.3],
      [-0.3, 0.5, 0.85],
    ],
    rightArm: [
      [0.85, -0.6, 0.1],
      [-0.1, 0.8, 0.7],
    ],
    leftLeg: [
      [0.35, -1, 0.15],
      [0.12, -1, -0.18],
    ],
    rightLeg: [
      [0.42, -1, -0.1],
      [0.1, -1, -0.15],
    ],
  },
  temperament: zunderTemperament,
  waist: { from: 1.25, to: 1.95 },
  crown: { at: [0, 2.74, 0], length: 0.5 },
  trousers: { from: 1.18, to: 0.98, gap: 0.1, spread: 0.045 },
  body: {
    profile: [
      [0, 0.9],
      [0.13, 0.93],
      [0.21, 1.12],
      [0.31, 1.5],
      [0.43, 1.95],
      [0.49, 2.3],
      [0.44, 2.58],
      [0.26, 2.72],
      [0, 2.75],
    ],
    depth: 0.8,
    bendAt: (height) => [
      0.05 * Math.sin((height - 0.9) * 2.3),
      -0.05 + 0.09 * Math.sin((height - 1) * 1.6),
    ],
    paint: cel("#d92a1a"),
    ribs: { count: 5, strength: 0.025 },
  },
  face: { width: 0.92, height: 0.98, at: 2.17, paint: paintZunderFace },
  shoulder: [0.42, 2.2],
  hip: [0.15, 1.06],
  armLengths: [0.52, 0.5],
  armRadii: [0.095, 0.12, 0.085],
  armColor: "#c02015",
  legLengths: [0.5, 0.5],
  legRadii: [0.13, 0.1, 0.075],
  legColor: "#c02015",
  fist: { size: 0.989, color: "#c02015", bandage: palette.bone },
  boot: { size: 1, color: "#2a2530", sole: "#15111b" },
  dress({ trunk, crown, trousers }) {
    addStalk(trunk, crown);
    const shorts = createCylinder(0.245, 0.34, 0.34, 40, 8);
    addPart(trousers, shorts, cel(palette.acid), [0, 1, -0.01]).scale.z = 0.86;
    const waistband = createCylinder(0.265, 0.255, 0.09);
    addPart(trunk, waistband, cel(palette.rubber), [0.02, 1.2, 0]).scale.z =
      0.84;
  },
};

function addStalk(trunk: Object3D, crown: Object3D): void {
  const green = cel("#4f7f2a");
  const cap = addPart(trunk, createBall(0.42, 40, 20), green, [0, 2.62, 0.02]);
  cap.scale.set(1.03, 0.4, 0.86);
  for (let leaf = 0; leaf < 6; leaf++) {
    const angle = leaf * 1.047 + 0.5;
    const [across, forward] = [Math.sin(angle), Math.cos(angle)];
    const part = addPart(trunk, createCone(0.12, 0.3, 4), green, [
      across * 0.39,
      2.52,
      forward * 0.32 + 0.02,
    ]);
    part.rotation.set(Math.PI - forward * 0.35, 0, across * -0.35);
    part.scale.z = 0.5;
  }
  const stalk = createTube(
    [
      new Vector3(0, 2.72, 0),
      new Vector3(0.02, 2.92, -0.02),
      new Vector3(0.16, 3.08, -0.05),
      new Vector3(0.36, 3.1, -0.06),
    ],
    { radius: 0.065, segments: 24, sides: 7 },
  );
  addPart(crown, stalk, cel("#3d6420"));
  const cut = createCylinder(0.09, 0.07, 0.06, 7);
  addPart(crown, cut, cel("#a8b36a"), [0.38, 3.1, -0.06]).rotation.z =
    Math.PI / 2;
}
