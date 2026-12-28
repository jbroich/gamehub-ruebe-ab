import { Bone, type Object3D } from "three";
import {
  findLane,
  findLaneZ,
  foreman,
  type Shift,
} from "../../../shared/minigames/foreman.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { buildBarrel, buildCrate } from "../minigame/goods.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { hang } from "./goods.ts";
import { railY, wallZ } from "./measures.ts";

const { cabinHeight, laneWidth, mostStore } = foreman;
/** The floor of a cabin is this large. Two of them have to fit side by side. */
const [width, depth] = [1.7, laneWidth - 0.14];
const roofHeight = 2.55;
const sillHeight = 0.5;
/** So many steps after letting go, the claw takes the next thing. */
const emptySteps = 8;

interface Cabin {
  readonly body: Bone;
  readonly crate: Bone;
  readonly barrel: Bone;
  readonly lit: readonly Bone[];
  readonly aim: Bone;
  readonly refusal: Bone;
}

/** Where the bosses sit, and what everybody has to see of what they are up to. */
export class Cabins {
  readonly #cabins: readonly Cabin[];

  constructor(pieces: Pieces, count: number) {
    this.#cabins = Array.from({ length: count }, () => ({
      body: pieces.add(buildCabin),
      crate: pieces.add(buildCrate),
      barrel: pieces.add(buildBarrel),
      lit: Array.from({ length: mostStore }, (_, lamp) =>
        pieces.add((piece) => buildLamp(piece, lamp)),
      ),
      aim: pieces.add((sign) => buildSign(sign, palette.acid, arrow)),
      refusal: pieces.add((sign) => buildSign(sign, palette.red, cross)),
    }));
  }

  show(
    pawns: readonly Pawn[],
    shift: Shift,
    step: number,
    isRunning: boolean,
  ): void {
    this.#cabins.forEach((cabin, position) => {
      const pawn = pawns[position];
      if (!pawn) return;
      const { x, z, shoveCoolDownSteps, velocityZ } = pawn;
      cabin.body.position.set(x, cabinHeight, z);
      // It swings a little when it starts and stops.
      cabin.body.rotation.x = velocityZ * 0.012;

      const kind = shift.nextLight;
      const store = shift.storeAt(position, step);
      const isEmpty = shoveCoolDownSteps > emptySteps || store < 1;
      for (const [joint, name] of [
        [cabin.crate, "CRATE"],
        [cabin.barrel, "BARREL"],
      ] as const) {
        if (isEmpty || kind !== name) hidePiece(joint);
        else hang(joint, name, x, z);
      }
      cabin.lit.forEach((lamp, index) => {
        lamp.position.set(
          x - 0.56 + index * 0.28,
          cabinHeight + 0.27,
          z + depth / 2 + 0.08,
        );
        lamp.scale.setScalar(index < Math.floor(store) ? 1 : 0);
      });

      const lane = findLane(pawn);
      const canDrop = shift.canDrop(position, lane, false, step);
      const pulse = 1 + 0.05 * Math.sin(step * 0.4);
      for (const [sign, isRight] of [
        [cabin.aim, canDrop],
        [cabin.refusal, !canDrop],
      ] as const) {
        sign.position.set(x, 0.014, findLaneZ(lane));
        sign.scale.setScalar(isRunning && isRight ? pulse : 0);
      }
    });
  }
}

/** A rail reaches across the whole belt, so that every lane has to worry. */
export function addRail(hall: Object3D, x: number): void {
  const front = 3.4;
  const length = front - wallZ;
  const middle = (front + wallZ) / 2;
  const beam = createBox(0.5, 0.34, length, 0.03);
  addPart(hall, beam, cel(palette.orange), [x, railY, middle]);
  const flange = createBox(0.8, 0.1, length, 0.02);
  addPart(hall, flange, cel(palette.darkOrange), [x, railY - 0.2, middle]);
  const end = createBox(0.9, 0.6, 0.12, 0.02);
  addPart(hall, end, cel(palette.ink), [x, railY, front]);
  const strut = createBlock(0.24, 2.6, 0.24);
  const brace = addPart(hall, strut, cel(palette.darkOrange), [
    x,
    railY - 0.8,
    wallZ + 1.1,
  ]);
  brace.rotation.x = 0.8;
}

/** Open to the front, so that everybody sees who is to blame. */
function buildCabin(cabin: Thing): void {
  const paint = cel(palette.acid);
  const iron = cel(palette.iron);
  const [right, front] = [width / 2, depth / 2];
  addPart(cabin, createBox(width, 0.14, depth, 0.03), iron, [0, -0.07, 0]);
  const back = createBlock(width - 0.1, roofHeight, 0.08);
  addPart(cabin, back, cel("#b8941a"), [0, roofHeight / 2, -front + 0.05]);
  const pane = createPanel(width - 0.5, 1);
  addPart(cabin, pane, flat("#ffd76a"), [0, 1.6, -front + 0.1]);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const post = createBlock(0.1, roofHeight, 0.1);
      const x = side * (right - 0.05);
      addPart(cabin, post, paint, [x, roofHeight / 2, end * (front - 0.05)]);
    }
    const flank = createBlock(0.08, sillHeight, depth - 0.1);
    addPart(cabin, flank, paint, [side * (right - 0.04), sillHeight / 2, 0]);
  }
  const sill = createBlock(width, sillHeight, 0.1);
  addPart(cabin, sill, paint, [0, sillHeight / 2, front]);
  const stripes = createHazardStripes(width - 0.1, 0.14, 9);
  const strip = cel("#ffffff", { drawing: stripes, isPulledForward: true });
  addDecal(cabin, createPanel(width - 0.1, 0.14), strip, [
    0,
    sillHeight - 0.1,
    front + 0.055,
  ]);
  for (let lamp = 0; lamp < mostStore; lamp++) {
    const socket = createCylinder(0.115, 0.115, 0.05, 14);
    addPart(cabin, socket, cel(palette.rubber), [
      -0.56 + lamp * 0.28,
      0.27 - 0.07,
      front + 0.06,
    ]).rotation.x = Math.PI / 2;
  }
  // Both levers, for light and for heavy things
  for (const [x, color] of [
    [-0.62, palette.bone],
    [0.62, palette.red],
  ] as const) {
    const rod = createCylinder(0.03, 0.03, 0.5, 8);
    addPart(cabin, rod, cel(palette.steel), [x, sillHeight + 0.2, front - 0.1]);
    const knob = createBall(0.085, 12, 8);
    addPart(cabin, knob, cel(color), [x, sillHeight + 0.48, front - 0.1]);
  }
  const roof = createBox(width + 0.24, 0.14, depth + 0.1, 0.03);
  addPart(cabin, roof, cel(palette.red), [0, roofHeight + 0.07, 0]);
  for (const side of [-1, 1]) {
    const trolley = createBlock(0.12, 0.62, 0.5);
    addPart(cabin, trolley, iron, [side * 0.42, roofHeight + 0.42, 0]);
    const wheel = createCylinder(0.13, 0.13, 0.12, 14);
    addPart(cabin, wheel, cel(palette.steel), [
      side * 0.34,
      roofHeight + 0.62,
      0,
    ]).rotation.z = Math.PI / 2;
  }
  // Holds whatever comes next.
  const rope = createCylinder(0.05, 0.05, 0.2, 8);
  addPart(cabin, rope, iron, [0, -0.2, 0]);
  const claw = createBlock(0.8, 0.09, 0.5);
  addPart(cabin, claw, cel(palette.red), [0, -0.26, 0]);
}

/** From the third one on, there is enough for something heavy. */
function buildLamp(lamp: Thing, index: number): void {
  const isEnough = index >= foreman.prices.heavy - 1;
  const light = flat(isEnough ? "#ff5a2a" : palette.lampCore);
  const glass = createCylinder(0.085, 0.085, 0.05, 14);
  addPart(lamp, glass, light, [0, -0.07, 0.02]).rotation.x = Math.PI / 2;
}

const arrow: readonly FlatPoint[] = [
  [-0.36, 0],
  [0, 0.3],
  [0, 0.12],
  [0.34, 0.12],
  [0.34, -0.12],
  [0, -0.12],
  [0, -0.3],
];
const cross: readonly FlatPoint[] = [
  [-0.32, -0.22],
  [-0.22, -0.32],
  [0, -0.1],
  [0.22, -0.32],
  [0.32, -0.22],
  [0.1, 0],
  [0.32, 0.22],
  [0.22, 0.32],
  [0, 0.1],
  [-0.22, 0.32],
  [-0.32, 0.22],
  [-0.1, 0],
];

/** Light on the belt. The shape says whether something may come down there. */
function buildSign(
  sign: Thing,
  color: string,
  symbol: readonly FlatPoint[],
): void {
  for (const [shape, paint, height] of [
    [plateOf(0.72, 0.62), palette.ink, 0],
    [plateOf(0.64, 0.54), color, 0.004],
    [symbol, palette.ink, 0.008],
  ] as const) {
    const decal = flat(paint, { isPulledForward: true });
    layDown(addDecal(sign, createCutout(shape), decal, [0, height, 0]));
  }
}

function plateOf(right: number, top: number): readonly FlatPoint[] {
  const cut = 0.2;
  return [
    [-right, -top + cut],
    [-right + cut, -top],
    [right - cut, -top],
    [right, -top + cut],
    [right, top - cut],
    [right - cut, top],
    [-right + cut, top],
    [-right, top - cut],
  ];
}
