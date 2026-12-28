import type { Bone } from "three";
import {
  type Board,
  cleaver,
  readAnnouncement,
  readState,
} from "../../../shared/minigames/cleaver.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCylinder,
  createDisc,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { bladeLength, spineY } from "./measures.ts";

/** How deep the edge goes into the wood. */
const cutDepth = 0.12;
const { blade, mostNotches, followSteps, announceSteps } = cleaver;
/** From then on, the place is settled, and the red is as large as the blade. */
const settledAt = followSteps / announceSteps;

interface ShownCleaver {
  readonly body: Bone;
  readonly calm: Bone;
  readonly alarm: Bone;
}

/** The cleavers, where they come down, and what they have left behind. */
export class Cleavers {
  readonly #cleavers: readonly ShownCleaver[];
  readonly #notches: readonly Bone[];

  constructor(pieces: Pieces, count: number) {
    this.#cleavers = Array.from({ length: count }, (_, index) => ({
      body: pieces.add((body) => buildCleaver(body, index)),
      calm: pieces.add((sign) => buildFrame(sign, palette.bone)),
      alarm: pieces.add((sign) => buildAlarm(sign)),
    }));
    this.#notches = Array.from({ length: mostNotches }, () =>
      pieces.add(buildNotch),
    );
  }

  show(
    board: Board,
    pawns: readonly Pawn[],
    step: number,
    isRunning: boolean,
  ): void {
    this.#cleavers.forEach((shown, position) => {
      const pawn = pawns[position];
      if (!pawn) return;
      this.#showCleaver(shown, pawn, step, isRunning);
    });
    const { notches } = board.details;
    this.#notches.forEach((joint, index) => {
      const notch = notches[index];
      if (!notch) return hidePiece(joint);
      joint.position.set(notch.x, 0.012 + index * 0.0004, notch.z);
      joint.scale.setScalar(1);
    });
  }

  #showCleaver(
    { body, calm, alarm }: ShownCleaver,
    pawn: Pawn,
    step: number,
    isRunning: boolean,
  ): void {
    const state = readState(pawn);
    const isDown = state === "DOWN";
    const shiver = state === "ANNOUNCED" ? 0.05 * Math.sin(step * 2.6) : 0;
    body.position.set(
      pawn.x + shiver,
      isDown ? -cutDepth : Math.max(-cutDepth, pawn.y),
      pawn.z,
    );
    // It leans into the way it moves.
    body.rotation.z = -pawn.velocityX * 0.022;
    const isComing = state === "ANNOUNCED" || state === "FALLING";
    const place = (sign: Bone, isVisible: boolean, size = 1) => {
      sign.position.set(pawn.x, 0.02, pawn.z);
      if (isVisible && isRunning) sign.scale.set(size, 1, size);
      else hidePiece(sign);
    };
    place(calm, state === "HANGING");
    place(
      alarm,
      isComing,
      0.55 + 0.45 * Math.min(1, readAnnouncement(pawn) / settledAt),
    );
  }
}

/** How wide it is above the edge. At the bottom, it is sharp. */
const shoulderX = blade.halfWidth * 0.86;
const shoulderY = 0.86;

/** Seen from the front: a wedge that gets as wide as the frame on the wood. */
const wedge: readonly FlatPoint[] = [
  [-0.05, 0],
  [0.05, 0],
  [shoulderX, shoulderY],
  [shoulderX, spineY],
  [-shoulderX, spineY],
  [-shoulderX, shoulderY],
];
/** Freshly sharpened, on both sides. */
const shine: readonly FlatPoint[] = [
  [-0.03, 0.04],
  [0.03, 0.04],
  [shoulderX - 0.06, shoulderY],
  [shoulderX - 0.06, shoulderY + 0.16],
  [0, 0.24],
  [-shoulderX + 0.06, shoulderY + 0.16],
  [-shoulderX + 0.06, shoulderY],
];

/** Its edge is at the origin, and its handle points away from the camera. */
function buildCleaver(body: Thing, index: number): void {
  const steel = cel("#aebfc4");
  addPart(body, createSlab(wedge, bladeLength), steel, [
    0,
    0,
    -bladeLength / 2,
  ]);
  const front = bladeLength / 2 + 0.006;
  addDecal(body, createSlab(shine, 0.004), cel("#eef5f5"), [0, 0, front]);
  // One can always hang it up, only not in this kitchen.
  const hole = createDisc(0.13, 20);
  addDecal(body, hole, cel(palette.ink), [shoulderX - 0.28, 1.02, front]);
  const spine = createBox(2 * shoulderX + 0.1, 0.16, bladeLength + 0.04, 0.04);
  addPart(body, spine, cel("#7f949a"), [0, spineY, 0]);
  const saddle = createBox(0.95, 0.16, 0.95, 0.05);
  const colors = [palette.red, palette.teal];
  addPart(body, saddle, cel(colors[index] ?? palette.red), [
    0,
    spineY + 0.1,
    0,
  ]);
  const wood = cel("#7a4522");
  const handleZ = -bladeLength / 2 - 1.05;
  const handle = createBox(0.36, 0.5, 2.1, 0.12);
  addPart(body, handle, wood, [0, spineY - 0.22, handleZ]);
  for (const at of [-0.6, 0, 0.6]) {
    const rivet = createCylinder(0.075, 0.075, 0.4, 12);
    addPart(body, rivet, cel(palette.acid), [
      0,
      spineY - 0.22,
      handleZ + at,
    ]).rotation.z = Math.PI / 2;
  }
  // On two chains, because one would be reckless.
  for (const z of [-bladeLength / 2 + 0.3, handleZ - 0.7]) {
    const rope = createCylinder(0.045, 0.045, 7, 6);
    addPart(body, rope, cel(palette.iron), [0, spineY + 3.5, z]);
  }
}

function buildFrame(sign: Thing, color: string): void {
  const { halfWidth, halfDepth } = blade;
  for (const [thickness, paint, height] of [
    [0.13, palette.ink, 0],
    [0.07, color, 0.004],
  ] as const) {
    const decal = flat(paint, { isPulledForward: true });
    for (const side of [-1, 1]) {
      const long = createPanel(thickness, 2 * halfDepth + thickness);
      const x = side * halfWidth;
      layDown(addDecal(sign, long, decal, [x, height, 0]));
      const short = createPanel(2 * halfWidth + thickness, thickness);
      const z = side * halfDepth;
      layDown(addDecal(sign, short, decal, [0, height, z]));
    }
  }
}

/** Grows until the blade is there. */
function buildAlarm(sign: Thing): void {
  const [width, depth] = [2 * blade.halfWidth, 2 * blade.halfDepth];
  for (const [more, paint, height] of [
    [0.14, palette.ink, 0],
    [0, palette.red, 0.004],
    [-0.4, "#ff7a3a", 0.008],
  ] as const) {
    const decal = flat(paint, { isPulledForward: true });
    const panel = createPanel(width + more, depth + more);
    layDown(addDecal(sign, panel, decal, [0, height, 0]));
  }
}

function buildNotch(notch: Thing): void {
  const half = blade.halfDepth;
  for (const [width, color, height] of [
    [0.34, "#8a5a24", 0],
    [0.18, "#3a2110", 0.002],
  ] as const) {
    const corners: FlatPoint[] = [
      [-width / 2, half * 0.86],
      [0, half],
      [width / 2, half * 0.8],
      [width * 0.4, 0],
      [width / 2, -half * 0.88],
      [0, -half],
      [-width / 2, -half * 0.8],
      [-width * 0.4, 0.2],
    ];
    const cut = createSlab(corners, 0.0005);
    layDown(addDecal(notch, cut, cel(color), [0, height, 0]));
  }
}
