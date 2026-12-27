import { type Object3D, Vector3 } from "three";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addRod } from "../ink/parts.ts";
import {
  createBall,
  createCloth,
  createCone,
  createCylinder,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import type { Body } from "./body.ts";
import type { FigureDesign } from "./design.ts";
import { bothSides } from "./face-brush.ts";
import { paintBaronFace } from "./faces/baron.ts";
import { addBand } from "./limbs.ts";
import { baronTemperament } from "./temperaments/baron.ts";

const coatColor = "#2b2536";
const furColor = "#d8b27a";

/** Baron, the aubergine: the boss in his coat, who never hurries. */
export const baron: FigureDesign = {
  size: 0.93,
  stance: {
    leftArm: [
      [0.45, -0.95, 0.05],
      [0.02, -1, 0.2],
    ],
    rightArm: [
      [0.75, -0.65, -0.05],
      [-0.75, -0.45, 0.5],
    ],
    leftLeg: [
      [0.12, -1, 0.06],
      [0.05, -1, 0],
    ],
    rightLeg: [
      [0.3, -1, 0.1],
      [0.15, -1, -0.1],
    ],
  },
  temperament: baronTemperament,
  waist: { from: 1.28, to: 1.75 },
  crown: { at: [0.04, 2.8, 0.03], length: 0.42 },
  coat: { hinge: 1.28, hem: 0.5 },
  body: {
    profile: [
      [0, 0.72],
      [0.35, 0.76],
      [0.56, 1],
      [0.58, 1.3],
      [0.48, 1.72],
      [0.4, 2.1],
      [0.37, 2.45],
      [0.29, 2.7],
      [0, 2.8],
    ],
    depth: 0.84,
    bendAt: (height) => [
      0.05 * Math.sin((height - 0.8) * 1.5),
      0.03 * (height - 1.4),
    ],
    paint: cel("#74408f"),
  },
  face: { width: 0.74, height: 0.84, at: 2.2, paint: paintBaronFace },
  shoulder: [0.4, 2.18],
  hip: [0.2, 0.92],
  armLengths: [0.6, 0.56],
  armRadii: [0.12, 0.11, 0.09],
  armColor: coatColor,
  legLengths: [0.44, 0.42],
  legRadii: [0.15, 0.12, 0.095],
  legColor: "#3a3346",
  fist: { size: 0.989, color: "#74408f" },
  boot: { size: 1.05, color: "#e8dcc0", sole: palette.rubber },
  dress({ trunk, crown, coat }, body) {
    addStalk(trunk, crown);
    addCoat(coat);
    addToothpick(trunk, body);
  },
  dressArm(forearm, arm) {
    addBand(forearm, arm, [0.22, 0], [0.14, 0.15], furColor);
  },
};

function addStalk(trunk: Object3D, crown: Object3D): void {
  const green = cel("#5d7a45");
  const cap = addPart(
    trunk,
    createBall(0.33, 36, 18),
    green,
    [0.04, 2.68, 0.03],
  );
  cap.scale.set(1.08, 0.5, 0.96);
  for (let leaf = 0; leaf < 7; leaf++) {
    const angle = leaf * 0.8976 + 0.45;
    const [across, forward] = [Math.sin(angle), Math.cos(angle)];
    const part = addPart(trunk, createCone(0.13, 0.46, 4), green, [
      0.04 + across * 0.345,
      2.56,
      0.03 + forward * 0.3,
    ]);
    part.rotation.set(Math.PI - forward * 0.18, 0, across * -0.18);
    part.scale.z = 0.42;
  }
  const stalk = createTube(
    [
      new Vector3(0.04, 2.78, 0.03),
      new Vector3(0.02, 2.98, 0.02),
      new Vector3(-0.1, 3.14, 0),
    ],
    { radius: 0.09, segments: 20, sides: 6 },
  );
  addPart(crown, stalk, cel("#47602f"));
  const cut = createCylinder(0.12, 0.1, 0.06, 6);
  addPart(crown, cut, cel("#a8b36a"), [-0.12, 3.16, 0]).rotation.z = 0.6;
}

function addLayer(
  coat: Object3D,
  profile: readonly FlatPoint[],
  halfOpening: number,
  color: string,
  depth: number,
): void {
  const cloth = createCloth(profile, halfOpening);
  addPart(coat, cloth, cel(color), [0.02, 0, 0]).scale.z = depth;
}

function addCoat(coat: Object3D): void {
  addLayer(
    coat,
    [
      [0.78, 0.42],
      [0.72, 0.8],
      [0.655, 1.2],
      [0.56, 1.62],
      [0.5, 1.86],
    ],
    0.42,
    coatColor,
    0.88,
  );
  addLayer(
    coat,
    [
      [0.52, 1.72],
      [0.66, 1.98],
      [0.7, 2.06],
    ],
    0.62,
    furColor,
    0.9,
  );
  for (const height of [1, 1.25]) {
    for (const side of bothSides) {
      addPart(coat, createBall(0.04, 14, 10), cel(palette.acid), [
        0.02 + side * 0.34,
        height,
        0.535 - (height - 1) * 0.1,
      ]);
    }
  }
}

function addToothpick(trunk: Object3D, body: Body): void {
  const mouth = body.frontAt(0.13, 1.97, 0.02);
  const tip = body.frontAt(0.13, 1.97).add(new Vector3(0.27, -0.05, 0.2));
  addRod(trunk, mouth, tip, [0.012, 0.003], cel("#f0d79a"));
}
