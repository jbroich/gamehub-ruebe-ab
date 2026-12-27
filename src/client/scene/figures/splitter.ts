import {
  BufferGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  type Object3D,
  Vector2,
} from "three";
import { cel, type Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart } from "../ink/parts.ts";
import { createCone, createCylinder } from "../shapes/geometries.ts";
import type { FigureDesign } from "./design.ts";
import { bothSides, eyeColor, goldTooth, paintFace } from "./face-brush.ts";
import { addBand } from "./limbs.ts";

const skinColor = "#dfe0ac";

/** Splitter, the leek: a long punk with a mohawk and studs on his vest. */
export const splitter: FigureDesign = {
  size: 0.84,
  stance: {
    leftArm: [
      [0.7, -0.75, -0.1],
      [0.45, 0.75, 0.4],
    ],
    rightArm: [
      [0.75, -0.7, 0],
      [-0.35, -0.9, 0.3],
    ],
    leftLeg: [
      [0.35, -1, 0.35],
      [-0.05, -1, -0.3],
    ],
    rightLeg: [
      [0.4, -1, 0.05],
      [0.25, -1, -0.1],
    ],
  },
  body: {
    profile: [
      [0, 0.98],
      [0.2, 1],
      [0.27, 1.12],
      [0.25, 1.4],
      [0.255, 1.9],
      [0.3, 2.3],
      [0.32, 2.62],
      [0.29, 2.8],
      [0, 2.86],
    ],
    depth: 0.9,
    bendAt: (height) => [
      -0.07 * Math.sin((height - 1) * 1.9),
      0.05 * Math.sin((height - 1) * 1.5),
    ],
    paint: cel("#ffffff", {
      drawing: { width: 1024, height: 1024, draw: drawStem },
    }),
  },
  // He looks equally mad in every mood.
  face: { width: 0.62, height: 0.74, at: 2.44, paint: createFace },
  shoulder: [0.29, 2.1],
  hip: [0.12, 1.12],
  armLengths: [0.58, 0.56],
  armRadii: [0.05, 0.062, 0.048],
  armColor: skinColor,
  legLengths: [0.55, 0.54],
  legRadii: [0.075, 0.062, 0.05],
  legColor: palette.navy,
  bareKneeColor: skinColor,
  fist: { size: 0.817, color: skinColor },
  boot: { size: 1.08, color: "#7a1f1c", sole: "#15111b" },
  dress(figure) {
    addLeaves(figure);
    addVest(figure);
    const trousers = createCylinder(0.3, 0.27, 0.24);
    addPart(figure, trousers, cel(palette.navy), [0, 1.08, 0]).scale.z = 0.92;
  },
  dressArm(figure, arm) {
    addBand(figure, arm, [0.2, 0.04], [0.075, 0.075], palette.rubber);
  },
};

interface Leaf {
  /** 0 points straight up. */
  readonly angle: number;
  readonly length: number;
  /** Where it is broken, as a part of its length. */
  readonly kinkAt?: number;
  readonly color: string;
  readonly width?: number;
}

const leaves: Leaf[] = [
  { angle: -0.75, length: 0.75, kinkAt: 0.55, color: palette.darkLeaf },
  { angle: 0.8, length: 0.8, kinkAt: 0.6, color: "#3d6a24" },
  { angle: -0.4, length: 1, color: "#5d8f30" },
  { angle: 0.42, length: 0.95, color: palette.darkLeaf },
  { angle: 0, length: 1.15, color: palette.leaf, width: 0.15 },
];

function addLeaves(figure: Object3D): void {
  for (const leaf of leaves) {
    addPart(figure, createLeaf(leaf), cel(leaf.color), [0.02, 2.74, 0]);
  }
}

/** A long strip with a fold along its middle, which ends in a point. */
function createLeaf({
  angle,
  length,
  kinkAt = 1,
  width = 0.13,
}: Leaf): BufferGeometry {
  const rowCount = 18;
  const [across, upwards] = [Math.sin(angle), Math.cos(angle)];
  // Keeps leaves on both sides from lying in the same plane.
  const drift = angle > 0 ? -0.02 : 0.02;
  const positions: number[] = [];
  const corners: number[] = [];
  for (let row = 0; row <= rowCount; row++) {
    const progress = row / rowCount;
    const reach =
      width *
      (progress < 0.1
        ? 0.7 + progress * 3
        : 1 - ((progress - 0.1) / 0.9) ** 2.4);
    const way = length * progress;
    const sag = Math.max(0, progress - kinkAt) * length * 1.5;
    const middleX = across * way * 0.75;
    const middleY = way * upwards - sag;
    for (const side of [-1, 0, 1]) {
      positions.push(
        middleX + side * reach * upwards,
        middleY - side * reach * across * 0.8,
        (side ? 0.05 : -0.03) + drift * progress,
      );
    }
    if (row === rowCount) continue;
    const left = row * 3;
    for (const first of [left, left + 1]) {
      corners.push(first, first + 1, first + 3);
      corners.push(first + 3, first + 1, first + 4);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(corners);
  geometry.computeVertexNormals();
  return geometry;
}

function addVest(figure: Object3D): void {
  const cloth = new LatheGeometry(
    [
      new Vector2(0.32, 1.22),
      new Vector2(0.315, 1.6),
      new Vector2(0.33, 1.94),
      new Vector2(0.36, 2.02),
    ],
    60,
    0.5,
    Math.PI * 2 - 1,
  );
  addPart(figure, cloth, cel("#1f1a28"), [-0.04, 0, 0.03]).scale.z = 0.95;
  for (const side of bothSides) {
    for (let row = 0; row < 4; row++) {
      const stud = addPart(figure, createCone(0.028, 0.06, 8), cel("#cfd6dc"), [
        -0.04 + side * (0.2 + (row % 2) * 0.05),
        1.36 + row * 0.17,
        0.29,
      ]);
      stud.rotation.x = Math.PI / 2;
    }
  }
}

/** White at the bottom and green at the top, with a jagged edge between. */
function drawStem(context: CanvasRenderingContext2D): void {
  const size = 1024;
  const zones = [
    { from: 0, color: "#f3ecd0" },
    { from: 0.5, color: "#f0ecc4" },
    { from: 0.72, color: "#cfdc8c" },
    { from: 0.86, color: "#9fbf52" },
    { from: 0.95, color: palette.leaf },
  ];
  const toothWidth = 32;
  for (const { from, color } of zones) {
    const edge = size * (1 - from);
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, size);
    for (let tooth = 0; tooth * toothWidth <= size; tooth++) {
      const height = from === 0 ? 0 : tooth % 2 ? 26 : -26;
      context.lineTo(tooth * toothWidth, edge + height);
    }
    context.lineTo(size, 0);
    context.lineTo(0, 0);
    context.fill();
  }
  context.strokeStyle = "#a9a878";
  const lineCount = 26;
  for (let line = 0; line < lineCount; line++) {
    const x = (line / lineCount) * size;
    context.lineWidth = line % 2 ? 3 : 5;
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x + 4, size);
    context.stroke();
  }
}

function createFace(): Drawing {
  return paintFace((brush) => {
    // One eye is wide open, the other one half closed.
    brush.dot([-0.38, -0.18], 0.34, palette.ink, 0.36);
    brush.dot([-0.38, -0.18], 0.29, eyeColor, 0.31);
    brush.dot([-0.32, -0.14], 0.065);
    brush.stroke([
      [-0.72, -0.02],
      [-0.5, 0.24],
      [-0.14, 0.16],
    ]);
    brush.eye(
      [
        [0.12, -0.2],
        [0.72, -0.3],
        [0.66, -0.06],
        [0.2, -0.02],
      ],
      0.04,
      [0.38, -0.14],
      0.06,
    );
    // Brows
    brush.fill([
      [0.06, -0.32],
      [0.8, -0.52],
      [0.78, -0.28],
      [0.1, -0.17],
    ]);
    brush.fill([
      [-0.8, -0.66],
      [-0.3, -0.74],
      [-0.06, -0.5],
      [-0.3, -0.58],
      [-0.74, -0.54],
    ]);
    brush.stroke(
      [
        [0.2, 0.06],
        [0.44, 0.1],
        [0.68, 0.02],
      ],
      0.045,
    );
    // Mouth
    brush.fill(
      [
        [-0.74, 0.2],
        [-0.3, 0.36],
        [0.2, 0.36],
        [0.78, 0.12],
        [0.62, 0.56],
        [0.16, 0.78],
        [-0.34, 0.72],
        [-0.62, 0.5],
      ],
      palette.ink,
      0.04,
    );
    const bone = palette.bone;
    const upperTeeth = [
      { x: -0.62, y: 0.3, width: 0.16, height: 0.16, slope: 0.04, color: bone },
      { x: -0.42, y: 0.38, width: 0.16, height: 0.2, slope: 0.04, color: bone },
      { x: -0.2, y: 0.41, width: 0.17, height: 0.13, slope: 0.04, color: bone },
      {
        x: 0.2,
        y: 0.41,
        width: 0.16,
        height: 0.22,
        slope: -0.05,
        color: goldTooth,
      },
      { x: 0.4, y: 0.34, width: 0.15, height: 0.16, slope: -0.05, color: bone },
      {
        x: 0.58,
        y: 0.26,
        width: 0.11,
        height: 0.14,
        slope: -0.05,
        color: bone,
      },
    ];
    for (const { x, y, width, height, slope, color } of upperTeeth) {
      brush.fill(
        [
          [x, y],
          [x + width * 0.92, y + slope],
          [x + width * 0.8, y + height],
          [x + width * 0.12, y + height * 0.9],
        ],
        color,
      );
    }
    for (const [x, y] of [
      [-0.4, 0.62],
      [-0.16, 0.7],
      [0.12, 0.7],
      [0.34, 0.62],
    ] as const) {
      brush.fill(
        [
          [x, y],
          [x + 0.15, y],
          [x + 0.13, y - 0.1],
          [x + 0.03, y - 0.12],
        ],
        bone,
      );
    }
  });
}
