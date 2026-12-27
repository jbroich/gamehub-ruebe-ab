import { type Object3D, Vector3 } from "three";
import { cel, type Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart } from "../ink/parts.ts";
import {
  createBall,
  createCone,
  createCylinder,
  createTube,
} from "../shapes/geometries.ts";
import type { FigureDesign } from "./design.ts";
import { bothSides, goldTooth, paintFace, throatColor } from "./face-brush.ts";
import type { Mood } from "./poses.ts";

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
  face: { width: 0.92, height: 0.98, at: 2.17, paint: createFace },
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
  dress(figure) {
    addStalk(figure);
    const shorts = createCylinder(0.245, 0.34, 0.34);
    addPart(figure, shorts, cel(palette.acid), [0, 1, -0.01]).scale.z = 0.86;
    const waistband = createCylinder(0.265, 0.255, 0.09);
    addPart(figure, waistband, cel(palette.rubber), [0.02, 1.2, 0]).scale.z =
      0.84;
  },
};

function addStalk(figure: Object3D): void {
  const green = cel("#4f7f2a");
  const cap = addPart(figure, createBall(0.42, 40, 20), green, [0, 2.62, 0.02]);
  cap.scale.set(1.03, 0.4, 0.86);
  for (let leaf = 0; leaf < 6; leaf++) {
    const angle = leaf * 1.047 + 0.5;
    const [across, forward] = [Math.sin(angle), Math.cos(angle)];
    const part = addPart(figure, createCone(0.12, 0.3, 4), green, [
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
  addPart(figure, stalk, cel("#3d6420"));
  const cut = createCylinder(0.09, 0.07, 0.06, 7);
  addPart(figure, cut, cel("#a8b36a"), [0.38, 3.1, -0.06]).rotation.z =
    Math.PI / 2;
}

const scarColor = "#ffb39a";

function createFace(mood: Mood): Drawing {
  return paintFace((brush) => {
    const isShouting = mood === "SHOUTING";
    for (const side of bothSides) {
      brush.eye(
        [
          [side * 0.66, -0.33],
          [side * 0.14, -0.04],
          [side * 0.2, 0.12],
          [side * 0.52, 0.06],
        ],
        0.035,
        [side * 0.32 + (isShouting ? 0.04 : 0), 0.02],
        0.075,
      );
      // Brow
      brush.fill([
        [side * 0.8, -0.5],
        [side * 0.1, -0.1],
        [side * 0.08, -0.3],
        [side * 0.3, -0.36],
        [side * 0.7, -0.66],
      ]);
      // Bags under the eyes, and the wrinkle between them
      brush.stroke(
        [
          [side * 0.6, 0.12],
          [side * 0.42, 0.2],
          [side * 0.22, 0.17],
        ],
        0.045,
      );
      brush.stroke([
        [side * 0.1, -0.1],
        [side * 0.05, 0.04],
        [side * 0.08, 0.16],
      ]);
    }
    // A scar with two stitches, interrupted by the eye
    brush.stroke(
      [
        [0.62, -0.98],
        [0.5, -0.62],
        [0.5, -0.42],
      ],
      0.075,
      scarColor,
    );
    brush.stroke(
      [
        [0.46, 0.08],
        [0.52, 0.2],
        [0.66, 0.34],
      ],
      0.075,
      scarColor,
    );
    for (const [x, y] of [
      [0.54, -0.74],
      [0.56, 0.24],
    ] as const) {
      brush.stroke(
        [
          [x - 0.13, y + 0.03],
          [x + 0.13, y - 0.04],
        ],
        0.035,
      );
    }
    if (isShouting) {
      brush.fill(
        [
          [-0.5, 0.36],
          [0, 0.3],
          [0.54, 0.22],
          [0.4, 0.74],
          [0, 0.86],
          [-0.36, 0.74],
        ],
        throatColor,
        0.05,
      );
      brush.fill(
        [
          [-0.46, 0.37],
          [0.5, 0.24],
          [0.44, 0.4],
          [-0.4, 0.5],
        ],
        palette.bone,
        0.025,
      );
      for (const x of [-0.24, -0.04, 0.16, 0.34]) {
        brush.stroke(
          [
            [x, 0.3],
            [x + 0.01, 0.5],
          ],
          0.025,
        );
      }
      brush.fill(
        [
          [-0.28, 0.76],
          [0.3, 0.74],
          [0.24, 0.62],
          [-0.2, 0.64],
        ],
        palette.bone,
        0.02,
      );
    } else {
      brush.fill(
        [
          [-0.5, 0.5],
          [-0.1, 0.44],
          [0.56, 0.2],
          [0.52, 0.42],
          [0.1, 0.64],
          [-0.34, 0.64],
        ],
        palette.ink,
        0.04,
      );
      const teeth = [
        { left: -0.34, right: -0.12, color: palette.bone },
        { left: -0.1, right: 0.1, color: palette.bone },
        { left: 0.12, right: 0.3, color: goldTooth },
        { left: 0.32, right: 0.48, color: palette.bone },
      ];
      // The grin rises to one side.
      const middleAt = (x: number) => 0.54 - (x + 0.34) * 0.22;
      for (const { left, right, color } of teeth) {
        brush.fill(
          [
            [left, middleAt(left) - 0.07],
            [right, middleAt(right) - 0.08],
            [right, middleAt(right) + 0.07],
            [left, middleAt(left) + 0.07],
          ],
          color,
        );
      }
      brush.stroke(
        [
          [0.56, 0.12],
          [0.66, 0.28],
          [0.6, 0.46],
        ],
        0.045,
      );
      brush.stroke(
        [
          [-0.56, 0.42],
          [-0.6, 0.54],
          [-0.52, 0.66],
        ],
        0.04,
      );
    }
    // Chin
    brush.stroke(
      [
        [-0.2, 0.8],
        [0, 0.86],
        [0.18, 0.8],
      ],
      0.035,
    );
  });
}
