import { type Object3D, Vector3 } from "three";
import type { Pad } from "../../../shared/map.ts";
import { colorOf } from "../../characters.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRod,
  addThing,
  layDown,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  createRing,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { writeStencil } from "../shapes/stencil.ts";
import { addCable, addCoil } from "./clutter.ts";
import { rankAs } from "./emphasis.ts";
import { addCrate, createHazardStripes, plankColorOf } from "./props.ts";

/** How far the free part of the deck reaches from the middle of the pad */
export const startReach = { x: 3.7, back: 1.15, front: 2 };
const deckHeight = 0.14;
/** The whole ship, with the wheelhouse on the left and the bow on the right */
const [stern, bow] = [-5.5, 4.6];
const { back, front } = startReach;
const depth = back + front;
const waterline = -1.25;

/**
 * The old barge that brought the gang into town. Everybody has room on its deck,
 * and a plank leads ashore to the first pad.
 */
export function buildStartStage(district: Object3D, { x, y, z }: Pad): void {
  const ship = rankAs(addThing(district, [x, y, z]), "WAY");
  buildHull(ship);
  buildDeck(ship);
  const signs = rankAs(addThing(district, [x, y, z]), "PAD");
  buildWheelhouse(ship, signs);
  hangPennants(signs);
  loadShip(ship);
  layPlank(ship, signs, y);
}

function buildHull(ship: Object3D): void {
  const side: FlatPoint[] = [
    [stern, 0.16],
    [stern + 0.35, waterline],
    [bow - 1.3, waterline],
    [bow - 0.3, -0.5],
    [bow + 0.18, 0.14],
    [bow - 0.5, 0.1],
  ];
  const hull = createSlab(side, depth);
  addPart(ship, hull, cel("#8c3a28"), [0, 0, -back]);
  const nose: FlatPoint[] = [
    [bow - 0.4, 0.1],
    [bow + 0.17, 0.1],
    [bow + 0.42, 0.52],
    [bow, 0.3],
  ];
  addPart(ship, createSlab(nose, depth), cel("#8c3a28"), [0, 0, -back]);
  // Below that, it has been repainted, but only where one can reach.
  const plate = createBox(bow - stern - 2, 0.42, 0.06, 0.02);
  const middleX = (bow + stern) / 2 - 0.35;
  addPart(ship, plate, cel(palette.navy), [middleX, -0.72, front + 0.02]);
  const band = createPanel(bow - stern - 1.1, 0.1);
  addDecal(ship, band, flat(palette.bone), [middleX, -0.4, front + 0.06]);
  const rail = createBox(bow - stern - 0.4, 0.12, 0.16, 0.03);
  for (const edge of [-back - 0.04, front + 0.04]) {
    const place = [(bow + stern) / 2 - 0.2, 0.13, edge] as const;
    addPart(ship, rail, cel(palette.bone), place);
  }
  // Tires instead of anything that costs money
  for (const at of [-3.6, -1.2, 1.2, 3.1]) {
    const tire = createRing(0.24, 0.1, 10, 20);
    addPart(ship, tire, cel(palette.rubber), [at, -0.42, front + 0.14]);
    const top = new Vector3(at, 0.12, front + 0.12);
    const end = new Vector3(at, -0.2, front + 0.14);
    addRod(ship, top, end, 0.025, cel(palette.sand));
  }
}

function buildDeck(ship: Object3D): void {
  const [left, right] = [stern + 0.25, bow - 0.45];
  const plankCount = 9;
  const width = depth / plankCount;
  for (let plank = 0; plank < plankCount; plank++) {
    const shape = createBox(right - left, 0.08, width - 0.02, 0.015);
    addPart(ship, shape, cel(plankColorOf(plank)), [
      (left + right) / 2,
      deckHeight - 0.04,
      -back + (plank + 0.5) * width,
    ]);
  }
}

const sign: Drawing = {
  width: 768,
  height: 224,
  draw(context) {
    context.fillStyle = palette.acid;
    context.fillRect(0, 0, 768, 224);
    context.strokeStyle = palette.ink;
    context.lineWidth = 14;
    context.strokeRect(14, 14, 740, 196);
    writeStencil(context, "START", { x: 384, y: 50, height: 124 });
  },
};

const nameplate: Drawing = {
  width: 768,
  height: 128,
  draw(context) {
    context.fillStyle = "#8c3a28";
    context.fillRect(0, 0, 768, 128);
    context.strokeStyle = palette.bone;
    writeStencil(context, "KNOLLE 7", { x: 384, y: 24, height: 80 });
  },
};

function buildWheelhouse(ship: Object3D, signs: Object3D): void {
  const house = addGroup(ship, [stern + 0.95, deckHeight, 0.15]);
  const height = 1.5;
  const wall = createBox(1.25, height, 1.7, 0.06);
  addPart(house, wall, cel(palette.bone), [0, height / 2, 0]);
  const base = createBox(1.31, 0.4, 1.76, 0.04);
  addPart(house, base, cel(palette.darkTeal), [0, 0.2, 0]);
  const roof = createBox(1.6, 0.12, 2, 0.04);
  addPart(house, roof, cel(palette.rust), [0.05, height + 0.05, 0]);
  const frame = createPanel(0.86, 0.6);
  addDecal(house, frame, flat(palette.ink), [0, 1, 0.862]);
  for (const pane of [-0.2, 0.2]) {
    const glass = createPanel(0.35, 0.48);
    addDecal(house, glass, flat(palette.windowLight), [pane, 1, 0.87]);
  }
  // The captain is asleep, so only the smoke pipe works.
  const pipe = createCylinder(0.13, 0.13, 0.7, 14);
  addPart(house, pipe, cel(palette.iron), [-0.45, height + 0.42, -0.5]);
  const ring = createCylinder(0.15, 0.15, 0.14, 14);
  addPart(house, ring, cel(palette.red), [-0.45, height + 0.6, -0.5]);
  for (const [part, color] of [palette.red, palette.bone].entries()) {
    const buoy = createRing(0.2, part ? 0.055 : 0.075, 8, 20);
    addPart(house, buoy, cel(color), [0.3, 0.35, 0.92 + part * 0.03]);
  }
  const box = createBox(1.95, 0.62, 0.16, 0.03);
  const place = [stern + 1.05, deckHeight + height + 0.46, 0.9] as const;
  addPart(signs, box, cel(palette.ink), place);
  const face = flat("#ffffff", { drawing: sign });
  addDecal(signs, createPanel(1.86, 0.54), face, [
    place[0],
    place[1],
    place[2] + 0.086,
  ]);
  const name = flat("#ffffff", { drawing: nameplate });
  const label = createPanel(1.5, 0.25);
  addDecal(signs, label, name, [0, -0.13, front + 0.07]);
}

/** One in the color of everybody who could be on board */
function hangPennants(signs: Object3D): void {
  const z = -back + 0.1;
  const mast = new Vector3(bow - 0.75, deckHeight, z);
  const top = new Vector3(bow - 0.75, 2.05, z);
  addRod(signs, mast, top, 0.05, cel(palette.oldWood));
  addPart(signs, createBall(0.09, 12, 8), cel(palette.acid), top.toArray());
  const start = new Vector3(stern + 1.6, 1.75, z);
  const sag = 0.32;
  const pointAt = (share: number) => {
    const point = start.clone().lerp(top, share);
    point.y -= sag * 4 * share * (1 - share);
    return point;
  };
  const points = [0, 0.25, 0.5, 0.75, 1].map(
    (share) => pointAt(share).toArray() as [number, number, number],
  );
  addCable(signs, points, palette.bone, 0.02);
  const cloth: FlatPoint[] = [
    [-0.2, 0],
    [0.2, 0],
    [0, -0.42],
  ];
  const count = 12;
  for (let pennant = 0; pennant < count; pennant++) {
    const place = pointAt((pennant + 0.5) / count).toArray();
    const color = cel(colorOf(pennant % 6));
    addPart(signs, createSlab(cloth, 0.02), color, place);
  }
}

/** What the gang lives on. All of it stands where nobody else does. */
function loadShip(ship: Object3D): void {
  addCrate(ship, [bow - 0.95, deckHeight, front - 0.5], 0.62, 0.12);
  for (const [x, y, z, size] of [
    [-0.14, 0.7, 0.08, 0.2],
    [0.16, 0.72, -0.08, 0.22],
    [0.02, 0.86, 0.05, 0.18],
  ] as const) {
    const place = [bow - 0.95 + x, deckHeight + y, front - 0.5 + z] as const;
    addPart(ship, createBall(size, 14, 10), cel(palette.leaf), place);
  }
  addCoil(ship, [stern + 0.5, deckHeight, front - 0.45], palette.sand);
}

/** The way ashore, with one arrow that says where it goes. */
function layPlank(ship: Object3D, signs: Object3D, height: number): void {
  const [from, to] = [-back - 0.1, -2.75];
  const x = startReach.x - 0.35;
  const slope = Math.atan2(height + deckHeight - 0.05, from - to);
  const length = Math.hypot(height + deckHeight, from - to);
  const plank = addGroup(ship, [
    x,
    (deckHeight - height + 0.05) / 2,
    (from + to) / 2,
  ]);
  plank.rotation.x = -slope;
  const board = createBox(1.15, 0.07, length + 0.2, 0.02);
  addPart(plank, board, cel(palette.palePlank));
  for (const step of [-0.5, -0.1, 0.3]) {
    const bar = createBox(1.15, 0.05, 0.08, 0.01);
    addPart(plank, bar, cel(palette.oldWood), [0, 0.05, step]);
  }
  const arrow = createCutout([
    [0, 0.5],
    [-0.45, 0],
    [-0.18, 0],
    [-0.18, -0.4],
    [0.18, -0.4],
    [0.18, 0],
    [0.45, 0],
  ]);
  const place = [x, deckHeight + 0.007, -back + 0.6] as const;
  layDown(addDecal(signs, arrow, flat(palette.acid), place));
  const stripes = createHazardStripes(1.3, 0.12, 9);
  const edge = flat("#ffffff", { drawing: stripes });
  const line = [x, deckHeight + 0.006, -back + 0.08] as const;
  layDown(addDecal(signs, createPanel(1.3, 0.12), edge, line));
}
