import { LatheGeometry, type Object3D, Vector2, Vector3 } from "three";
import { cel, type Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addRod } from "../ink/parts.ts";
import {
  createBall,
  createCone,
  createCylinder,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import type { Body } from "./body.ts";
import type { FigureDesign } from "./design.ts";
import { bothSides, goldTooth, paintFace } from "./face-brush.ts";
import { addBand } from "./limbs.ts";
import type { Mood } from "./poses.ts";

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
  face: { width: 0.74, height: 0.84, at: 2.2, paint: createFace },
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
  dress(figure, body) {
    addStalk(figure);
    addCoat(figure);
    addToothpick(figure, body);
  },
  dressArm(figure, arm) {
    addBand(figure, arm, [0.22, 0], [0.14, 0.15], furColor);
  },
};

function addStalk(figure: Object3D): void {
  const green = cel("#5d7a45");
  const cap = addPart(
    figure,
    createBall(0.33, 36, 18),
    green,
    [0.04, 2.68, 0.03],
  );
  cap.scale.set(1.08, 0.5, 0.96);
  for (let leaf = 0; leaf < 7; leaf++) {
    const angle = leaf * 0.8976 + 0.45;
    const [across, forward] = [Math.sin(angle), Math.cos(angle)];
    const part = addPart(figure, createCone(0.13, 0.46, 4), green, [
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
  addPart(figure, stalk, cel("#47602f"));
  const cut = createCylinder(0.12, 0.1, 0.06, 6);
  addPart(figure, cut, cel("#a8b36a"), [-0.12, 3.16, 0]).rotation.z = 0.6;
}

/** Cloth around the body, which is open in front. */
function addCloth(
  figure: Object3D,
  profile: readonly FlatPoint[],
  halfOpening: number,
  color: string,
  depth: number,
): void {
  const cloth = new LatheGeometry(
    profile.map(([radius, height]) => new Vector2(radius, height)),
    60,
    halfOpening,
    Math.PI * 2 - halfOpening * 2,
  );
  addPart(figure, cloth, cel(color), [0.02, 0, 0]).scale.z = depth;
}

function addCoat(figure: Object3D): void {
  addCloth(
    figure,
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
  addCloth(
    figure,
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
      addPart(figure, createBall(0.04, 14, 10), cel(palette.acid), [
        0.02 + side * 0.34,
        height,
        0.535 - (height - 1) * 0.1,
      ]);
    }
  }
}

function addToothpick(figure: Object3D, body: Body): void {
  const mouth = body.frontAt(0.13, 1.97, 0.02);
  const tip = body.frontAt(0.13, 1.97).add(new Vector3(0.27, -0.05, 0.2));
  addRod(figure, mouth, tip, [0.012, 0.003], cel("#f0d79a"));
}

function createFace(mood: Mood): Drawing {
  return paintFace((brush) => {
    const isShouting = mood === "SHOUTING";
    // Heavy lids, which only open for a moment.
    const lid = isShouting ? -0.24 : -0.1;
    for (const side of bothSides) {
      brush.eye(
        [
          [side * 0.66, lid],
          [side * 0.13, lid + 0.03],
          [side * 0.16, 0.1],
          [side * 0.36, 0.18],
          [side * 0.58, 0.1],
        ],
        0.035,
        [side * 0.34 + 0.06, 0.02],
        0.085,
      );
      brush.fill(
        [
          [side * 0.76, lid - 0.04],
          [side * 0.7, lid - 0.22],
          [side * 0.36, lid - 0.28],
          [side * 0.1, lid - 0.12],
          [side * 0.1, lid + 0.04],
        ],
        "#4a2560",
        0.035,
      );
      // Two bags under each eye
      brush.stroke(
        [
          [side * 0.6, 0.18],
          [side * 0.38, 0.28],
          [side * 0.16, 0.2],
        ],
        0.045,
      );
      brush.stroke(
        [
          [side * 0.62, 0.26],
          [side * 0.4, 0.36],
          [side * 0.22, 0.3],
        ],
        0.03,
      );
      // Moustache
      brush.stroke(
        [
          [side * 0.02, 0.46],
          [side * 0.24, 0.42],
          [side * 0.46, 0.52],
          [side * 0.58, 0.44],
        ],
        0.075,
      );
    }
    // Brows, one of them raised
    brush.stroke(
      [
        [-0.74, -0.5],
        [-0.44, -0.6],
        [-0.14, -0.44],
      ],
      0.085,
    );
    brush.stroke(
      [
        [0.12, -0.52],
        [0.44, -0.76],
        [0.76, -0.58],
      ],
      0.085,
    );
    if (isShouting) {
      brush.dot([0.02, 0.72], 0.17, palette.ink, 0.15);
      brush.fill(
        [
          [-0.1, 0.62],
          [0.14, 0.62],
          [0.12, 0.68],
          [-0.08, 0.68],
        ],
        palette.bone,
      );
    } else {
      brush.strokeEvenly(
        [
          [-0.28, 0.68],
          [0.04, 0.7],
          [0.42, 0.58],
        ],
        0.06,
      );
      brush.fill(
        [
          [0.18, 0.64],
          [0.3, 0.61],
          [0.29, 0.7],
          [0.19, 0.72],
        ],
        goldTooth,
        0.02,
      );
    }
  });
}
