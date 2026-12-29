import type { Object3D } from "three";
import { findFoot } from "../../../shared/minigames/crate-craze.ts";
import { palletHalfWidth } from "../../../shared/minigames/crate-tower.ts";
import {
  addContainer,
  type ContainerColors,
  createHazardStripes,
} from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  layDown,
} from "../ink/parts.ts";
import { createTone, giveTone } from "../minigame/emphasis.ts";
import {
  createBlock,
  createBox,
  createCylinder,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { groundY, hullZ, quayEdgeZ } from "./measures.ts";

const hullColor = "#2a5366";
const deckY = 5;
/** Darker than by day, because the figures are in front of them. */
const cargoColors = {
  navy: ["#27506a", "#1a3a50"],
  teal: ["#22606e", "#174552"],
  plum: ["#553360", "#3d2247"],
  rust: ["#83301f", "#5c1f16"],
  slate: ["#3f545c", "#2c3d45"],
} as const satisfies Record<string, ContainerColors>;

/** Cold, because nearly all crates are red and brown */
const harborTone = createTone("surroundings", "#4a6a80");
const groundTone = createTone("ground", "#7d9694");

/** The quay at night, with the ship that brought the wind along. */
export function buildQuay(quay: Object3D, figureCount: number): void {
  const harbor = giveTone(addGroup(quay), harborTone);
  addSky(harbor);
  addGround(harbor);
  addShip(harbor);
  for (let position = 0; position < figureCount; position++) {
    const { x, z } = findFoot(position, figureCount);
    addPallet(quay, x, z);
  }
  const edge = findFoot(figureCount - 1, figureCount).x;
  addStores(harbor, edge);
}

const skyBottom = 0;
const skyHeight = 40;
/** From the horizon up, and up to which height. The night comes from above. */
const skyStripes = [
  ["#ef8a24", 9.4],
  ["#d1531f", 12.4],
  ["#96301f", 16.4],
  ["#5a1f2c", 22.5],
  ["#331524", skyHeight],
] as const;

const sky: Drawing = {
  width: 1280,
  height: 800,
  draw(context) {
    const pixelsPerMeter = 800 / skyHeight;
    const toY = (height: number) => 800 - (height - skyBottom) * pixelsPerMeter;
    for (const [color, height] of skyStripes.toReversed()) {
      context.fillStyle = color;
      context.fillRect(0, toY(height), 1280, 800);
    }
    context.fillStyle = "#f7d24a";
    context.beginPath();
    context.arc(640, toY(13.4), 30, 0, 7);
    context.fill();
    context.fillStyle = "#2a1622";
    for (const [left, width, height] of [
      [120, 22, 15],
      [152, 16, 17],
      [560, 34, 11],
      [716, 18, 13.5],
      [1120, 26, 16],
    ] as const) {
      context.fillRect(left, toY(height), width, 800);
    }
    context.strokeStyle = "#2a1622";
    context.lineWidth = 6;
    context.beginPath();
    for (const [left, height] of [
      [330, 18],
      [1010, 20.5],
    ] as const) {
      const top = toY(height);
      context.moveTo(left, 800);
      context.lineTo(left, top - 26);
      context.lineTo(left + 118, top);
      context.moveTo(left - 58, top);
      context.lineTo(left + 124, top);
      context.moveTo(left, top - 26);
      context.lineTo(left - 52, top);
      context.moveTo(left + 100, top);
      context.lineTo(left + 100, top + 40);
    }
    context.stroke();
  },
};

function addSky(quay: Object3D): void {
  const panel = createPanel(64, skyHeight);
  const paint = flat("#ffffff", { drawing: sky });
  const place = [0, skyBottom + skyHeight / 2, -30] as const;
  addPart(quay, panel, paint, place).castShadow = false;
}

function addGround(quay: Object3D): void {
  const depth = 40;
  const slab = createPanel(80, depth);
  const paint = cel("#8aa39c");
  const place = [0, groundY, quayEdgeZ + depth / 2] as const;
  giveTone(layDown(addPart(quay, slab, paint, place)), groundTone);
  const water = createPanel(80, 12);
  layDown(addPart(quay, water, cel(palette.water), [0, -1.6, hullZ]));
  // The joints between the slabs of concrete.
  for (const z of [-2.6, 2.2, 6.4]) {
    const joint = createPanel(80, 0.045);
    layDown(addDecal(quay, joint, flat("#1d3437"), [0, groundY + 0.004, z]));
  }
  for (let x = -21; x <= 21; x += 4.2) {
    const joint = createPanel(0.045, 16);
    layDown(addDecal(quay, joint, flat("#1d3437"), [x, groundY + 0.004, 2.8]));
  }
  const kerb = createBox(80, 0.34, 0.5, 0.03);
  addPart(quay, kerb, cel(palette.concrete), [0, groundY + 0.12, quayEdgeZ]);
  const stripes = createHazardStripes(40, 0.26, 58);
  const strip = createPanel(40, 0.26);
  addDecal(quay, strip, cel("#ffffff", { drawing: stripes }), [
    0,
    groundY + 0.13,
    quayEdgeZ + 0.256,
  ]);
  for (const x of [-10.6, -5.3, 0, 5.3, 10.6]) addBollard(quay, x);
}

function addBollard(quay: Object3D, x: number): void {
  const z = quayEdgeZ + 0.75;
  const bollard = addThing(quay, [x, groundY, z]);
  const iron = cel(palette.iron);
  addPart(bollard, createCylinder(0.19, 0.25, 0.56, 18), iron, [0, 0.28, 0]);
  addPart(bollard, createCylinder(0.31, 0.27, 0.16, 18), iron, [0, 0.6, 0]);
}

function addShip(quay: Object3D): void {
  const ship = addThing(quay, [0, 0, hullZ]);
  const hull: FlatPoint[] = [
    [-19, deckY + 1.9],
    [-16.4, -2],
    [30, -2],
    [30, deckY],
    [-12, deckY],
    [-14.5, deckY + 0.9],
  ];
  const side = createSlab(hull, 3);
  addPart(ship, side, cel(hullColor), [0, 0, -3]);
  const draught = createBlock(48, 1.5, 0.05);
  addPart(ship, draught, cel("#8c2f22"), [7, -0.95, 0.02]);
  const seam = cel("#1f4152");
  for (const y of [1.5, 2.9, 4.2]) {
    addPart(ship, createBlock(46, 0.07, 0.05), seam, [6.6, y, 0.02]);
  }
  const wood = cel(palette.bone);
  addPart(ship, createBox(43, 0.16, 0.24, 0.03), wood, [8.6, deckY, 0.05]);
  for (let post = 0; post < 22; post++) {
    const rail = createCylinder(0.03, 0.03, 0.75, 6);
    addPart(ship, rail, wood, [-11.4 + post * 1.5, deckY + 0.4, 0]);
  }
  addPart(ship, createBlock(40, 0.05, 0.05), wood, [8.5, deckY + 0.78, 0]);
  addName(ship);
  addDraughtMarks(ship);

  const deck = createBlock(44, 0.1, 12);
  addPart(ship, deck, cel("#1d3f4d"), [8, deckY - 0.06, -6]);
  const { navy, teal, plum, rust, slate } = cargoColors;
  for (const [x, row, width, colors] of [
    [-9.6, 0, 3.2, teal],
    [-6.2, 0, 3.2, plum],
    [-2.8, 0, 3.2, navy],
    [3.2, 0, 3.2, slate],
    [6.6, 0, 3.2, plum],
    [10, 0, 3.2, teal],
    [13.4, 0, 3.2, rust],
    [-8, 1, 3.2, rust],
    [-4.5, 1, 3.2, slate],
    [5, 1, 3.2, navy],
    [8.4, 1, 3.2, teal],
    [11.8, 1, 3.2, plum],
    [-6.4, 2, 3.2, navy],
    [9.4, 2, 3.2, rust],
  ] as const) {
    addContainer(ship, [x, deckY + row * 1.5, -1.5], width, colors);
  }
}

/** Letters and numbers as strokes, because a font may load too late. */
const glyphs: Readonly<Record<string, readonly (readonly FlatPoint[])[]>> = {
  K: [
    [
      [0, 0],
      [0, 1],
    ],
    [
      [0.62, 0],
      [0.05, 0.55],
      [0.6, 1],
    ],
  ],
  O: [
    [
      [0.1, 0],
      [0.5, 0],
      [0.62, 0.14],
      [0.62, 0.86],
      [0.5, 1],
      [0.1, 1],
      [0, 0.86],
      [0, 0.14],
      [0.1, 0],
    ],
  ],
  M: [
    [
      [0, 1],
      [0, 0],
      [0.38, 0.62],
      [0.76, 0],
      [0.76, 1],
    ],
  ],
  P: [
    [
      [0, 1],
      [0, 0],
      [0.48, 0],
      [0.6, 0.14],
      [0.6, 0.4],
      [0.48, 0.54],
      [0, 0.54],
    ],
  ],
  S: [
    [
      [0.6, 0.12],
      [0.48, 0],
      [0.1, 0],
      [0, 0.12],
      [0, 0.38],
      [0.58, 0.6],
      [0.6, 0.86],
      [0.48, 1],
      [0.1, 1],
      [0, 0.88],
    ],
  ],
  T: [
    [
      [0, 0],
      [0.64, 0],
    ],
    [
      [0.32, 0],
      [0.32, 1],
    ],
  ],
  "2": [
    [
      [0, 0.16],
      [0.12, 0],
      [0.48, 0],
      [0.58, 0.16],
      [0.56, 0.4],
      [0, 1],
      [0.62, 1],
    ],
  ],
  "4": [
    [
      [0.5, 1],
      [0.5, 0],
      [0, 0.68],
      [0.68, 0.68],
    ],
  ],
};
const glyphWidths: Readonly<Record<string, number>> = { M: 0.76, " ": 0.3 };

function createLettering(text: string, height: number): Drawing {
  const lineWidth = height * 0.2;
  const spacing = 0.4 * height;
  const widthOf = (letter: string) => (glyphWidths[letter] ?? 0.62) * height;
  const letters = [...text];
  const width =
    letters.reduce((sum, letter) => sum + widthOf(letter) + spacing, 0) +
    lineWidth;
  return {
    width: Math.round(width),
    height: Math.round(height + 2 * lineWidth),
    draw(context) {
      context.strokeStyle = palette.bone;
      context.lineWidth = lineWidth;
      context.lineJoin = "miter";
      let left = lineWidth;
      for (const letter of letters) {
        for (const line of glyphs[letter] ?? []) {
          context.beginPath();
          for (const [x, y] of line) {
            context.lineTo(left + x * height, lineWidth + y * height);
          }
          context.stroke();
        }
        left += widthOf(letter) + spacing;
      }
    },
  };
}

function addLettering(
  parent: Object3D,
  text: string,
  height: number,
  x: number,
  y: number,
): void {
  const drawing = createLettering(text, 120);
  const scale = (height * 1.4) / drawing.height;
  const panel = createPanel(drawing.width * scale, height * 1.4);
  addDecal(parent, panel, cel("#ffffff", { drawing }), [x, y, 0.06]);
}

/** The name of a ship that has been waiting for its papers for a while. */
function addName(ship: Object3D): void {
  addLettering(ship, "MS KOMPOST", 0.72, -8.3, 3.55);
}

/** How deep it lies in the water. */
function addDraughtMarks(ship: Object3D): void {
  for (const x of [13]) {
    addLettering(ship, "4", 0.4, x, 3.5);
    addLettering(ship, "2", 0.4, x, 2.2);
  }
}

function addPallet(quay: Object3D, x: number, z: number): void {
  const pallet = addThing(quay, [x, groundY, z]);
  for (const row of [-1, 0, 1]) {
    const beam = createBlock(2 * palletHalfWidth, 0.1, 0.14);
    addPart(pallet, beam, cel(palette.darkPlank), [0, 0.05, row * 0.46]);
  }
  for (let board = 0; board < 5; board++) {
    const plank = createBlock(0.27, 0.06, 1.14);
    const color = cel(board % 2 ? palette.plank : palette.palePlank);
    addPart(pallet, plank, color, [(board - 2) * 0.3325, 0.13, 0]);
  }
}

/** What else stands around on both sides. No crates, they belong on the towers. */
function addStores(quay: Object3D, edge: number): void {
  const { teal, rust } = cargoColors;
  addContainer(quay, [-edge - 5.4, groundY, -2.6], 4, teal);
  addContainer(quay, [-edge - 5.8, groundY + 1.5, -2.6], 4, rust);
  for (const [x, z] of [
    [-2.7, 1.6],
    [-3.5, 0.9],
    [3.2, -0.4],
  ] as const) {
    addBarrel(quay, (x < 0 ? -edge : edge) + x, z);
  }
}

function addBarrel(quay: Object3D, x: number, z: number): void {
  const barrel = addThing(quay, [x, groundY, z]);
  addPart(
    barrel,
    createCylinder(0.38, 0.38, 1.04, 26),
    cel(palette.blue),
    [0, 0.52, 0],
  );
  for (const y of [0.05, 0.52, 0.99]) {
    const hoop = createCylinder(0.41, 0.41, 0.08, 26);
    addPart(barrel, hoop, cel(palette.darkTeal), [0, y, 0]);
  }
}
