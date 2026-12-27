import { type Object3D, Vector3 } from "three";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addGroup, addPart, type Position } from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createRing,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import type { FigureDesign } from "./design.ts";
import { bothSides } from "./face-brush.ts";
import { paintLockeFace } from "./faces/locke.ts";
import { createCollarLeaf } from "./leaf.ts";
import { lockeTemperament } from "./temperaments/locke.ts";

const skinColor = "#ece6c6";
const dressColor = "#1f6b6e";
const handbagPlace: Position = [-0.699, 0.43, 0.2];
/** Where the dress begins on the picture of the body, from the top. */
const dressFrom = 0.47;

/** Locke, the cauliflower: a grandmother nobody dares to help over the street. */
export const locke: FigureDesign = {
  size: 0.95,
  stance: {
    leftArm: [
      [0.55, -0.85, 0.15],
      [0.12, -1, 0.2],
    ],
    rightArm: [
      [0.75, -0.45, 0.25],
      [-0.25, 0.75, 0.75],
    ],
    leftLeg: [
      [0.3, -1, 0.1],
      [0.05, -1, 0],
    ],
    rightLeg: [
      [0.3, -1, 0.1],
      [0.05, -1, 0],
    ],
  },
  temperament: lockeTemperament,
  waist: { from: 0.75, to: 1.2 },
  // The whole perm wobbles on her head, but only a little.
  crown: { at: [0, 1.7, 0.08], length: 1.3 },
  collar: {
    at: [0, 1.16, 0.05],
    radius: 0.45,
    length: 0.4,
    sway: 0.5,
    lift: 0.16,
  },
  // In the stance, the bag just touches the ground.
  pendulum: { hangsOn: "LEFT_HAND", at: handbagPlace, length: 0.572 },
  body: {
    profile: [
      [0, 0.42],
      [0.46, 0.44],
      [0.53, 0.62],
      [0.5, 0.9],
      [0.42, 1.18],
      [0.45, 1.4],
      [0.47, 1.7],
      [0.4, 1.95],
      [0, 2.02],
    ],
    depth: 0.86,
    bendAt: (height) => [0, 0.14 * Math.max(0, height - 0.9)],
    paint: cel("#ffffff", {
      drawing: { width: 2048, height: 1024, draw: drawStemAndDress },
    }),
    detail: { columns: 48, rows: 48 },
  },
  face: { width: 0.84, height: 0.84, at: 1.55, paint: paintLockeFace },
  shoulder: [0.44, 1.24],
  hip: [0.19, 0.5],
  armLengths: [0.4, 0.38],
  armRadii: [0.13, 0.12, 0.085],
  armColor: dressColor,
  legLengths: [0.2, 0.2],
  legRadii: [0.13, 0.115, 0.1],
  legColor: "#b98a6a",
  fist: { size: 1.032, color: skinColor, isAlwaysClosed: true },
  boot: { size: 1.05, color: "#5a3a26", sole: "#15111b" },
  dress({ trunk, crown, collar, pendulum }) {
    for (const { place, radius, color } of perm.florets) {
      const floret = createBall(radius, 14, 9);
      addPart(crown, floret, cel(color), place).scale.y = 0.92;
    }
    addCollar(collar);
    for (const side of bothSides) {
      const earring = createBall(0.055, 12, 8);
      addPart(trunk, earring, cel(palette.acid), [side * 0.5, 1.5, 0.16]);
    }
    addHandbag(pendulum);
  },
  dressHand(hand, side) {
    if (side === 1) addBrassKnuckles(hand);
  },
};

interface Floret {
  readonly place: Position;
  readonly radius: number;
  readonly color: string;
}

/**
 * Everything about her that looks random. It is made up in the same order as in
 * the approved picture, where the dress came before the perm. That way every
 * flower and every floret is where the owner has seen it.
 */
const perm = growPerm();

function growPerm() {
  const random = createRandom(33);
  const fibers = Array.from({ length: 60 }, () => ({
    width: random.between(3, 7),
    x: random.between(0, 2048),
    drift: random.between(-14, 14),
  }));
  const flowers = Array.from({ length: 90 }, (): FlatPoint => [
    random.between(0, 2048),
    random.between(dressFrom * 1024 + 50, 984),
  ]);
  const colors = ["#fbf6e4", "#f3ecd2", "#fffaf0"];
  const florets: Floret[] = [];
  for (const { latitude, count, distance, size } of [
    { latitude: 0.05, count: 13, distance: 0.56, size: 0.2 },
    { latitude: 0.5, count: 12, distance: 0.54, size: 0.21 },
    { latitude: 0.95, count: 9, distance: 0.42, size: 0.21 },
    { latitude: 1.35, count: 5, distance: 0.2, size: 0.2 },
  ]) {
    const isLowest = latitude < 0.3;
    for (let number = 0; number < count; number++) {
      const angle = (number / count) * 6.283 + latitude * 3;
      const forward = Math.cos(angle) * distance * 0.9 + 0.1;
      // The lowest row leaves the face free.
      if (isLowest && forward > 0.28) continue;
      florets.push({
        place: [
          Math.sin(angle) * distance,
          1.9 + Math.sin(latitude) * 0.42 - (isLowest ? 0.12 : 0),
          forward - (forward > 0.3 ? 0.06 : 0),
        ],
        radius: size * random.between(0.88, 1.12),
        color: colors[florets.length % 3] ?? skinColor,
      });
    }
  }
  return { fibers, flowers, florets };
}

function addCollar(collar: Object3D): void {
  for (const [angle, length] of [
    [-2.5, 0.62],
    [-1.75, 0.66],
    [-1.05, 0.56],
    [1.05, 0.56],
    [1.75, 0.66],
    [2.5, 0.62],
    [3.14, 0.6],
  ] as const) {
    const leaf = createCollarLeaf(angle, 0.86, (progress) => ({
      place: [
        0.43 + length * progress * 0.62,
        1.16 + 0.2 * Math.sin(progress * 2.5) - 0.34 * progress ** 2,
      ],
      halfWidth:
        0.2 *
        Math.sin(Math.PI * Math.min(1, 0.18 + progress * 0.82)) *
        (1 + 0.1 * Math.sin(progress * 22)),
      fold: [0.05, 0],
    }));
    const isOnShoulder = Math.abs(angle) > 1.5 && Math.abs(angle) < 2;
    const color = isOnShoulder ? palette.darkLeaf : "#5d8f30";
    addPart(collar, leaf, cel(color), [0, 0, 0.05]);
  }
}

function addHandbag(pendulum: Object3D): void {
  const bag = addGroup(pendulum, handbagPlace);
  bag.rotation.y = 0.5;
  const handle = createTube(
    Array.from({ length: 9 }, (_, step) => {
      const angle = (step / 8) * Math.PI;
      return new Vector3(Math.cos(angle) * 0.17, Math.sin(angle) * 0.17, 0);
    }),
    { radius: 0.028, segments: 14, sides: 6 },
  );
  addPart(bag, handle, cel("#5a1410"), [0, -0.172, 0]);
  addPart(
    bag,
    createBox(0.58, 0.4, 0.22, 0.07),
    cel("#a3271f"),
    [0, -0.372, 0],
  );
  const gold = cel(palette.acid);
  addPart(bag, createBox(0.6, 0.07, 0.24, 0.02), gold, [0, -0.192, 0]);
  addPart(bag, createBall(0.05, 12, 8), gold, [0, -0.232, 0.13]);
}

function addBrassKnuckles(hand: Object3D): void {
  const brass = cel(palette.acid);
  for (let finger = 0; finger < 4; finger++) {
    const ring = createRing(0.045, 0.024, 6, 14);
    addPart(hand, ring, brass, [-0.096 + finger * 0.064, -0.19, 0.13]);
  }
  addPart(hand, createBox(0.29, 0.05, 0.06, 0.02), brass, [0, -0.245, 0.11]);
}

/** The stem is her face, and the apron dress begins right below it. */
function drawStemAndDress(context: CanvasRenderingContext2D): void {
  const [width, height] = [2048, 1024];
  context.fillStyle = skinColor;
  context.fillRect(0, 0, width, height);
  context.strokeStyle = "#cfc79c";
  for (const fiber of perm.fibers) {
    context.lineWidth = fiber.width;
    context.beginPath();
    context.moveTo(fiber.x, 0);
    context.lineTo(fiber.x + fiber.drift, height * 0.5);
    context.stroke();
  }

  const top = dressFrom * height;
  context.fillStyle = dressColor;
  context.fillRect(0, top, width, height);
  const petalColors = ["#e07a3a", palette.bone, palette.rust];
  perm.flowers.forEach(([x, y], number) => {
    const drawDot = (across: number, down: number, radius: number) => {
      context.beginPath();
      context.arc(x + across, y + down, radius, 0, 7);
      context.fill();
    };
    context.fillStyle = petalColors[number % 3] ?? palette.bone;
    for (let petal = 0; petal < 5; petal++) {
      const angle = petal * 1.257;
      drawDot(Math.cos(angle) * 13, Math.sin(angle) * 13, 10);
    }
    context.fillStyle = palette.acid;
    drawDot(0, 0, 7);
  });

  context.fillStyle = palette.ink;
  context.fillRect(width / 2 - 5, top, 10, height);
  context.fillStyle = palette.bone;
  context.strokeStyle = palette.ink;
  context.lineWidth = 6;
  for (let button = 0; button < 4; button++) {
    context.beginPath();
    context.arc(width / 2 + 30, top + 90 + button * 115, 17, 0, 7);
    context.fill();
    context.stroke();
  }
}
