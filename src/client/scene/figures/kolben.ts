import { Float32BufferAttribute, type Object3D, Vector3 } from "three";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart } from "../ink/parts.ts";
import {
  createBall,
  createCloth,
  createCylinder,
  createRing,
  createTube,
} from "../shapes/geometries.ts";
import type { Body } from "./body.ts";
import type { FigureDesign } from "./design.ts";
import { paintKolbenFace } from "./faces/kolben.ts";
import { createCollarLeaf } from "./leaf.ts";
import { kolbenTemperament } from "./temperaments/kolben.ts";

const cornColor = "#f0bd17";
const huskColor = "#8c9c3e";
const darkHuskColor = "#74842c";
const trouserColor = "#6b1f3a";
/** Popped corn, and teeth of the same color. */
const popcornColor = "#fff6dc";

const picture = { width: 1536, height: 1536 };
/** The rest of the picture is the husk his jacket is made of. */
const cornShare = 0.75;

const paint = cel("#ffffff", {
  drawing: {
    ...picture,
    draw(context) {
      drawHusk(context);
      drawKernels(context);
    },
  },
});

/** Kolben, the corn: a show-off with a quiff, a gold chain and a short fuse. */
export const kolben: FigureDesign = {
  size: 0.93,
  stance: {
    leftArm: [
      [0.7, -0.8, 0.05],
      [-0.6, -0.2, 0.75],
    ],
    rightArm: [
      [0.85, -0.35, 0.1],
      [0.35, 0.9, 0.35],
    ],
    leftLeg: [
      [0.3, -1, 0.3],
      [0.02, -1, -0.25],
    ],
    rightLeg: [
      [0.42, -1, -0.05],
      [0.12, -1, -0.1],
    ],
  },
  temperament: kolbenTemperament,
  waist: { from: 1.3, to: 1.95 },
  crown: { at: [0.04, 2.72, 0.08], length: 0.8 },
  trousers: { from: 1.08, to: 0.9, gap: 0.12, spread: 0.02 },
  coat: { hinge: 1.3, hem: 0.98 },
  collar: {
    at: [0.03, 1.84, 0.02],
    radius: 0.52,
    length: 0.4,
    sway: 0.2,
    lift: 0.03,
  },
  burst: [0.05, 2.55, 0.05],
  pendulum: { hangsOn: "NECK", at: [0.03, 1.72, 0.1], length: 0.4 },
  body: {
    profile: [
      [0, 0.86],
      [0.3, 0.88],
      [0.4, 1.1],
      [0.45, 1.6],
      [0.44, 2.05],
      [0.38, 2.45],
      [0.24, 2.76],
      [0, 2.86],
    ],
    depth: 0.86,
    bendAt: (height) => [
      0.05 * Math.sin((height - 0.9) * 1.6),
      0.05 * (height - 1.4),
    ],
    paint,
    detail: { columns: 48, rows: 40 },
    drawingShare: cornShare,
  },
  face: { width: 0.78, height: 0.84, at: 2.18, paint: paintKolbenFace },
  shoulder: [0.45, 2],
  hip: [0.17, 1],
  armLengths: [0.52, 0.5],
  armRadii: [0.12, 0.1, 0.085],
  armColor: huskColor,
  legLengths: [0.46, 0.46],
  legRadii: [0.14, 0.115, 0.1],
  legColor: trouserColor,
  fist: { size: 0.989, color: cornColor },
  boot: { size: 1.12, color: palette.bone, sole: "#15111b" },
  dress(hooks, body) {
    const { trunk, crown, trousers, coat, collar, pendulum, burst } = hooks;
    addQuiff(crown);
    addPopcorn(trunk);
    addFlyingPopcorn(burst);
    addJacket(coat);
    addCollar(collar);
    addChain(pendulum, body);
    const tracksuit = createCylinder(0.36, 0.31, 0.24, 40, 6);
    addPart(trousers, tracksuit, cel(trouserColor), [0, 0.98, 0]).scale.z =
      0.88;
  },
  dressHand(hand, side, isOpen) {
    for (const finger of side === 1 ? [0, 2] : [1, 3]) {
      addRing(hand, finger, isOpen);
    }
  },
};

/** Thick strands that rise above the forehead and fall down behind the head. */
function addQuiff(crown: Object3D): void {
  const strands = [
    { color: "#7a3a1c", across: 0 },
    { color: "#93502a", across: 0.07 },
    { color: "#66301a", across: -0.07 },
    { color: "#a8623a", across: 0.13 },
    { color: "#7a3a1c", across: -0.13 },
    { color: "#93502a", across: 0.02 },
  ];
  strands.forEach(({ color, across }, strand) => {
    const [third, half] = [strand % 3, strand % 2];
    const hair = createTube(
      [
        new Vector3(across * 0.6 + 0.04, 2.74, 0.1),
        new Vector3(across, 3.02 + third * 0.04, 0.16),
        new Vector3(across * 1.4, 3.1 + half * 0.05, -0.1),
        new Vector3(across * 1.7 - 0.02, 2.92, -0.36),
        new Vector3(across * 1.9, 2.66 - third * 0.06, -0.46),
      ],
      { radius: 0.062 + half * 0.014, segments: 20, sides: 8 },
    );
    addPart(crown, hair, cel(color));
  });
}

/** On one temple, he got too hot once. */
function addPopcorn(trunk: Object3D): void {
  for (const [x, y, z, radius] of [
    [-0.36, 2.56, 0.1, 0.09],
    [-0.43, 2.62, 0.08, 0.075],
    [-0.35, 2.66, 0.06, 0.08],
    [-0.41, 2.53, 0.13, 0.06],
  ] as const) {
    addPart(trunk, createBall(radius, 10, 8), cel(popcornColor), [x, y, z]);
  }
}

/** When he loses his temper, it gets hot enough for a few more. */
function addFlyingPopcorn(burst: Object3D): void {
  const paintOfPopcorn = cel(popcornColor);
  for (const [x, y, z] of [
    [-0.5, 2.85, 0.25],
    [0.2, 3.15, -0.15],
    [0.62, 2.75, 0.1],
    [-0.3, 2.95, -0.5],
  ] as const) {
    for (const [across, up, radius] of [
      [-0.03, 0, 0.045],
      [0.03, 0.015, 0.05],
      [-0.005, 0.045, 0.04],
    ] as const) {
      const bud = createBall(radius, 7, 5);
      addPart(burst, bud, paintOfPopcorn, [x + across, y + up, z]);
    }
  }
}

function addJacket(coat: Object3D): void {
  const halfOpening = 0.62;
  const jacket = createCloth(
    [
      [0.47, 0.98],
      [0.5, 1.2],
      [0.52, 1.6],
      [0.54, 1.96],
      [0.5, 2.08],
    ],
    halfOpening,
  );
  // Cloth usually has just one color, so it does not know its place on a
  // picture yet.
  const position = jacket.getAttribute("position");
  const drawingPoints: number[] = [];
  for (let point = 0; point < position.count; point++) {
    const angle = Math.atan2(position.getX(point), position.getZ(point));
    const around = (angle + Math.PI * 2) % (Math.PI * 2);
    const height = (position.getY(point) - 0.98) / 1.1;
    drawingPoints.push(
      (around - halfOpening) / (Math.PI * 2 - halfOpening * 2),
      // Keeps away from the kernels, or they would shine through at the hem.
      cornShare + (1 - cornShare) * (0.04 + height * 0.94),
    );
  }
  jacket.setAttribute("uv", new Float32BufferAttribute(drawingPoints, 2));
  addPart(coat, jacket, paint, [0.03, 0, 0.02]).scale.z = 0.9;
}

function addCollar(collar: Object3D): void {
  for (const [angle, length, width] of [
    [-2.7, 0.85, 0.26],
    [-2, 0.8, 0.25],
    [-1.25, 0.72, 0.24],
    [-0.78, 0.5, 0.17],
    [0.78, 0.5, 0.17],
    [1.25, 0.72, 0.24],
    [2, 0.8, 0.25],
    [2.7, 0.85, 0.26],
  ] as const) {
    const steepness = Math.abs(angle) < 1 ? 0.55 : 0.8;
    const leaf = createCollarLeaf(angle, 0.9, (progress) => ({
      place: [
        0.5 + 0.34 * progress ** 2 + 0.05 * progress,
        1.84 + length * progress * steepness - 0.1 * progress ** 2,
      ],
      halfWidth: width * (1 - progress ** 2.2),
      // Without it, a leaf seen from its edge would break into dots.
      fold: [0, 0.08 * Math.min(1, (1 - progress) * 5)],
    }));
    const color = Math.abs(angle) > 2.3 ? darkHuskColor : huskColor;
    addPart(collar, leaf, cel(color), [0.03, 0, 0.02]);
  }
}

function addChain(pendulum: Object3D, body: Body): void {
  const gold = cel(palette.acid);
  const linkCount = 17;
  for (let link = 0; link < linkCount; link++) {
    const angle = -1.15 + (link / (linkCount - 1)) * 2.3;
    const height = 1.72 - Math.cos(angle * 1.25) * 0.3;
    const place = body.frontAt(Math.sin(angle) * 0.42, height, 0.035);
    const ring = createRing(0.043, 0.017, 5, 10);
    addPart(pendulum, ring, gold, place.toArray()).rotation.set(
      0,
      link % 2 ? 1.2 : 0,
      angle,
    );
  }
  const place = body.frontAt(0, 1.33, 0.05);
  const pendant = createCylinder(0.1, 0.1, 0.04, 6);
  addPart(pendulum, pendant, gold, place.toArray()).rotation.x = Math.PI / 2;
  place.z += 0.002;
  const hole = createCylinder(0.045, 0.045, 0.05, 16);
  addPart(pendulum, hole, cel(palette.ink), place.toArray()).rotation.x =
    Math.PI / 2;
}

function addRing(hand: Object3D, finger: number, isOpen: boolean): void {
  const gold = cel(palette.acid);
  const ring = createRing(0.04, 0.018, 5, 10);
  if (!isOpen) {
    const place = [-0.096 + finger * 0.064, -0.17, 0.07] as const;
    addPart(hand, ring, gold, place).rotation.x = Math.PI / 2;
    return;
  }
  // Open fingers are spread, see `addFingers`.
  const spread = (finger - 1.5) * 0.22;
  addPart(hand, ring, gold, [
    -0.1 + finger * 0.066 - Math.sin(spread) * 0.04,
    -0.27 + Math.cos(spread) * 0.04,
    0.02,
  ]).rotation.set(Math.PI / 2, 0, spread, "ZYX");
}

function drawKernels(context: CanvasRenderingContext2D): void {
  const { width } = picture;
  const height = picture.height * cornShare;
  const top = picture.height - height;
  const [rowCount, columnCount] = [23, 26];
  const colors = [cornColor, "#f5c92e", "#e8b010"];
  context.fillStyle = "#b8860f";
  context.fillRect(0, top, width, height);
  for (let row = 0; row < rowCount; row++) {
    for (let column = 0; column < columnCount; column++) {
      // A few of them have gone bad.
      const isBad = (row * 7 + column * 13) % 29 === 0;
      const color = colors[(row * 5 + column * 3) % 3] ?? cornColor;
      context.fillStyle = isBad ? "#a8571a" : color;
      context.beginPath();
      context.roundRect(
        (column / columnCount) * width + 3,
        top + (row / rowCount) * height + 2.5,
        width / columnCount - 6,
        height / rowCount - 5,
        17,
      );
      context.fill();
    }
  }
}

function drawHusk(context: CanvasRenderingContext2D): void {
  const { width, height } = picture;
  context.fillStyle = huskColor;
  context.fillRect(0, 0, width, height);
  const lineCount = 70;
  for (let line = 0; line < lineCount; line++) {
    const x = (line / lineCount) * width;
    context.strokeStyle = line % 2 ? darkHuskColor : "#a9b85a";
    context.lineWidth = 6 + (line % 3) * 4.5;
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x + 12, height * (1 - cornShare));
    context.stroke();
  }
}
