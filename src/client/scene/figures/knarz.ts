import type { Object3D } from "three";
import { cel, type Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart } from "../ink/parts.ts";
import {
  createBox,
  createCone,
  createCylinder,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import type { FigureDesign } from "./design.ts";
import { bothSides, paintFace, throatColor } from "./face-brush.ts";
import { addBand } from "./limbs.ts";
import type { Mood } from "./poses.ts";

const armColor = "#e0a24a";

/** Knarz, the onion: wide, heavy and with fists like shovels. */
export const knarz: FigureDesign = {
  size: 0.92,
  stance: {
    leftArm: [
      [0.55, -0.85, 0.1],
      [-0.05, -1, 0.35],
    ],
    rightArm: [
      [0.55, -0.85, 0.1],
      [-0.05, -1, 0.35],
    ],
    leftLeg: [
      [0.3, -1, 0.1],
      [0.1, -1, 0],
    ],
    rightLeg: [
      [0.3, -1, 0.1],
      [0.1, -1, 0],
    ],
  },
  body: {
    profile: [
      [0, 0.42],
      [0.38, 0.45],
      [0.72, 0.68],
      [0.93, 1.05],
      [0.94, 1.38],
      [0.74, 1.72],
      [0.42, 1.92],
      [0.2, 2.1],
      [0.13, 2.28],
      [0, 2.3],
    ],
    depth: 0.84,
    bendAt: (height) => [0, 0.04 * (height - 1)],
    paint: cel("#ffffff", {
      drawing: { width: 2048, height: 1024, draw: drawPeel },
    }),
  },
  face: { width: 1.3, height: 1.22, at: 1.32, paint: createFace },
  shoulder: [0.86, 1.52],
  hip: [0.32, 0.56],
  armLengths: [0.5, 0.5],
  armRadii: [0.2, 0.25, 0.16],
  armColor,
  legLengths: [0.24, 0.24],
  legRadii: [0.19, 0.17, 0.13],
  legColor: "#3d4a5c",
  fist: { size: 1.591, color: armColor },
  boot: { size: 1.3, color: "#3a2a22", sole: "#15111b" },
  dress(figure) {
    addTopknot(figure);
    addBelt(figure);
  },
  dressArm(figure, arm, side) {
    if (side === 1) return;
    addBand(figure, arm, [0.28, 0.05], [0.23, 0.22], palette.rubber);
  },
};

/** Dry shoots, held together by a red band. */
function addTopknot(figure: Object3D): void {
  for (let shoot = 0; shoot < 9; shoot++) {
    const angle = shoot * 0.7;
    const [across, forward] = [Math.sin(angle), Math.cos(angle)];
    const size = shoot % 3;
    const color = shoot % 2 ? "#b98232" : "#8a5a20";
    const part = addPart(
      figure,
      createCone(0.05, 0.3 + size * 0.13, 5),
      cel(color),
      [across * 0.07, 2.38 + size * 0.05, forward * 0.07],
    );
    part.rotation.set(forward * 0.5, 0, -across * 0.5);
  }
  const band = createRing(0.17, 0.04, 8);
  addPart(figure, band, cel(palette.red), [0, 2.17, 0.04]).rotation.x =
    Math.PI / 2;
}

function addBelt(figure: Object3D): void {
  const belt = createCylinder(0.75, 0.66, 0.16, 60);
  const leather = cel(palette.rubber);
  addPart(figure, belt, leather, [0, 0.67, -0.01]).scale.z = 0.86;
  const buckle = createBox(0.3, 0.23, 0.07, 0.02);
  addPart(figure, buckle, cel(palette.acid), [0, 0.67, 0.63]);
  const hole = createBox(0.17, 0.11, 0.08, 0.01);
  addPart(figure, hole, leather, [0, 0.67, 0.64]);
}

function drawPeel(context: CanvasRenderingContext2D): void {
  const [width, height] = [2048, 1024];
  context.fillStyle = "#cf8a2e";
  context.fillRect(0, 0, width, height);
  const random = createRandom(21);
  const lineCount = 46;
  for (let line = 0; line < lineCount; line++) {
    const x = (line / lineCount) * width + random.between(-9, 9);
    context.beginPath();
    context.moveTo(x, height * random.between(0.02, 0.3));
    context.bezierCurveTo(
      x + random.between(-14, 14),
      height * 0.4,
      x + random.between(-14, 14),
      height * 0.6,
      x,
      height * random.between(0.72, 0.98),
    );
    context.lineWidth = random.between(3, 9);
    context.strokeStyle = line % 3 ? "#a4611c" : "#e6ab54";
    context.stroke();
  }
  drawPeeledSpot(context, width, height);
}

/** On his back, the outer skin came off. */
function drawPeeledSpot(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const edge: FlatPoint[] = [
    [0.655, 0.16],
    [0.7, 0.2],
    [0.73, 0.15],
    [0.79, 0.23],
    [0.775, 0.36],
    [0.8, 0.47],
    [0.75, 0.56],
    [0.725, 0.5],
    [0.7, 0.61],
    [0.67, 0.5],
    [0.682, 0.36],
  ];
  context.fillStyle = "#f0dfae";
  context.strokeStyle = palette.ink;
  context.lineWidth = 9;
  context.lineJoin = "round";
  context.beginPath();
  for (const [x, y] of edge) context.lineTo(x * width, y * height);
  context.closePath();
  context.fill();
  context.stroke();
  context.lineWidth = 4;
  for (const x of [0.7, 0.725, 0.75]) {
    context.beginPath();
    context.moveTo(x * width, 0.24 * height);
    context.lineTo((x + 0.004) * width, 0.47 * height);
    context.stroke();
  }
}

function createFace(mood: Mood): Drawing {
  return paintFace((brush) => {
    for (const side of bothSides) {
      brush.eye(
        [
          [side * 0.42, -0.2],
          [side * 0.1, -0.04],
          [side * 0.12, 0.07],
          [side * 0.34, 0.04],
        ],
        0.03,
        [side * 0.21, -0.01],
        0.05,
      );
      brush.stroke(
        [
          [side * 0.42, 0.08],
          [side * 0.28, 0.15],
          [side * 0.12, 0.12],
        ],
        0.04,
      );
      // Cheeks
      brush.stroke([
        [side * 0.56, 0.16],
        [side * 0.62, 0.36],
        [side * 0.5, 0.56],
      ]);
    }
    // One brow for both eyes, with wrinkles above
    brush.fill([
      [-0.6, -0.3],
      [-0.52, -0.5],
      [-0.14, -0.24],
      [0.14, -0.24],
      [0.52, -0.5],
      [0.6, -0.3],
      [0.08, -0.04],
      [-0.08, -0.04],
    ]);
    for (const side of bothSides) {
      brush.stroke(
        [
          [side * 0.08, -0.34],
          [side * 0.03, -0.5],
        ],
        0.04,
      );
    }
    if (mood === "SHOUTING") {
      brush.fill(
        [
          [-0.44, 0.28],
          [0.44, 0.28],
          [0.5, 0.6],
          [0.3, 0.74],
          [-0.3, 0.74],
          [-0.5, 0.6],
        ],
        throatColor,
        0.05,
      );
      for (const side of bothSides) {
        brush.fill(
          [
            [side * 0.38, 0.72],
            [side * 0.18, 0.74],
            [side * 0.26, 0.42],
          ],
          palette.bone,
          0.025,
        );
      }
    } else {
      brush.strokeEvenly(
        [
          [-0.56, 0.5],
          [-0.3, 0.4],
          [0, 0.38],
          [0.3, 0.4],
          [0.56, 0.5],
        ],
        0.085,
      );
      // Tusks
      for (const side of bothSides) {
        brush.fill(
          [
            [side * 0.36, 0.43],
            [side * 0.17, 0.41],
            [side * 0.25, 0.2],
          ],
          palette.bone,
          0.028,
        );
      }
      brush.stroke(
        [
          [-0.2, 0.6],
          [0, 0.64],
          [0.2, 0.6],
        ],
        0.04,
      );
    }
    const random = createRandom(12);
    for (let stubble = 0; stubble < 80; stubble++) {
      const [x, y] = [random.between(-0.62, 0.62), random.between(0.5, 0.92)];
      const isBelowMouth = y > 0.5 + Math.abs(x) * 0.1;
      const isOnChin = x ** 2 / 0.42 + (y - 0.4) ** 2 / 0.27 < 1;
      if (!isBelowMouth || !isOnChin) continue;
      brush.stroke(
        [
          [x, y],
          [x + 0.012, y + 0.035],
        ],
        0.018,
      );
    }
  });
}
