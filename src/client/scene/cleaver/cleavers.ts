import type { Bone } from "three";
import {
  type Board,
  cleaver,
  readAnnouncement,
  readState,
  readStuck,
} from "../../../shared/minigames/cleaver.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCylinder,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { bladeLength, spineY } from "./measures.ts";

/** How deep the edge goes into the wood. */
const cutDepth = 0.12;
const { blade, mostNotches } = cleaver;

interface ShownCleaver {
  readonly body: Bone;
  readonly calm: Bone;
  readonly alarm: Bone;
  readonly warning: Bone;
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
      warning: pieces.add(buildWarning),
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
      this.#showCleaver(board, shown, pawn, step, isRunning);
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
    board: Board,
    { body, calm, alarm, warning }: ShownCleaver,
    pawn: Pawn,
    step: number,
    isRunning: boolean,
  ): void {
    const state = readState(pawn);
    const isDown = state === "DOWN" || state === "STUCK";
    const shiver = state === "ANNOUNCED" ? 0.05 * Math.sin(step * 2.6) : 0;
    body.position.set(
      pawn.x + shiver,
      isDown ? -cutDepth : Math.max(-cutDepth, pawn.y),
      pawn.z,
    );
    // It leans into the way it moves, and it rattles while it is stuck.
    const rattle =
      state === "STUCK" ? 0.09 * Math.sin(step * 1.3) * readStuck(pawn) : 0;
    body.rotation.z = -pawn.velocityX * 0.022 + rattle;
    const isNotched = board.findNotch(pawn) !== undefined;
    const isHanging = state === "HANGING" || state === "RISING";
    const isComing = state === "ANNOUNCED" || state === "FALLING";
    const place = (sign: Bone, isVisible: boolean, size = 1) => {
      sign.position.set(pawn.x, 0.02, pawn.z);
      if (isVisible && isRunning) sign.scale.set(size, 1, size);
      else hidePiece(sign);
    };
    place(calm, isHanging && !isNotched);
    place(alarm, isComing, 0.55 + 0.45 * readAnnouncement(pawn));
    // Everybody sees that a blow would get stuck here.
    place(warning, isHanging && isNotched);
  }
}

const outline: readonly FlatPoint[] = [
  [-bladeLength / 2, 0.05],
  [-bladeLength / 2 + 0.2, 0],
  [bladeLength / 2 - 0.35, 0],
  [bladeLength / 2, 0.3],
  [bladeLength / 2, spineY],
  [-bladeLength / 2, spineY],
];

/** Its edge is at the origin, and its handle points away from the camera. */
function buildCleaver(body: Thing, index: number): void {
  const steel = cel("#aebfc4");
  // Built along x, but it cuts along z.
  const plate = addPart(body, createSlab(outline, 0.2), steel, [0.1, 0, 0]);
  plate.rotation.y = -Math.PI / 2;
  const edge: FlatPoint[] = [
    [-bladeLength / 2 + 0.12, 0.05],
    [bladeLength / 2 - 0.36, 0.05],
    [bladeLength / 2 - 0.12, 0.3],
    [-bladeLength / 2 + 0.12, 0.3],
  ];
  for (const side of [-1, 1]) {
    const shine = createSlab(edge, 0.01);
    const part = addDecal(body, shine, cel("#e6eff0"), [
      side * 0.112 + 0.005,
      0,
      0,
    ]);
    part.rotation.y = -Math.PI / 2;
  }
  // One can always hang it up, only not in this kitchen.
  const hole = createCylinder(0.16, 0.16, 0.24, 18);
  addPart(body, hole, cel(palette.ink), [
    0,
    spineY - 0.32,
    bladeLength / 2 - 0.45,
  ]).rotation.z = Math.PI / 2;
  const spine = createBox(0.34, 0.12, bladeLength + 0.02, 0.03);
  addPart(body, spine, cel("#7f949a"), [0, spineY, 0]);
  const saddle = createBox(0.62, 0.16, 0.95, 0.05);
  const colors = [palette.red, palette.teal];
  addPart(body, saddle, cel(colors[index] ?? palette.red), [
    0,
    spineY + 0.1,
    0,
  ]);
  const wood = cel("#7a4522");
  const handleZ = -bladeLength / 2 - 1.05;
  const handle = createBox(0.36, 0.5, 2.1, 0.12);
  addPart(body, handle, wood, [0, spineY - 0.32, handleZ]);
  for (const at of [-0.6, 0, 0.6]) {
    const rivet = createCylinder(0.075, 0.075, 0.4, 12);
    addPart(body, rivet, cel(palette.acid), [
      0,
      spineY - 0.32,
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
  const [halfWidth, halfDepth] = [blade.halfWidth + 0.12, blade.halfDepth];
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
  const [width, depth] = [2 * blade.halfWidth + 0.3, 2 * blade.halfDepth + 0.1];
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

/** A cross means the same everywhere. */
function buildWarning(sign: Thing): void {
  buildFrame(sign, palette.acid);
  for (const [thickness, paint, height] of [
    [0.24, palette.ink, 0.008],
    [0.13, palette.acid, 0.012],
  ] as const) {
    for (const turn of [-1, 1]) {
      const decal = flat(paint, { isPulledForward: true });
      const bar = layDown(
        addDecal(sign, createPanel(thickness, 1.5), decal, [0, height, 0]),
      );
      bar.rotation.z = turn * 0.6;
    }
  }
}

function buildNotch(notch: Thing): void {
  const half = blade.halfDepth;
  for (const [width, color, height] of [
    [0.17, "#8a5a24", 0],
    [0.09, "#3a2110", 0.002],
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
