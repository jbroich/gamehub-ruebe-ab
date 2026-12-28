import { type Bone, MathUtils } from "three";
import type { Side } from "../../../shared/minigames/mole.ts";
import { cel, flat } from "../ink/paint.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { addWord } from "../market-bell/lettering.ts";
import {
  createBlock,
  createCutout,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { plankDepth, plankWidth } from "./measures.ts";

const wood = "#d29a52";
const darkness = "#0d0912";
const thickness = 0.05;

/** As deep as the planks, so that nobody overlooks it. */
const crackShape: readonly FlatPoint[] = [
  [-0.12, -0.46],
  [0.02, -0.46],
  [0.16, -0.16],
  [0.5, -0.08],
  [0.18, -0.03],
  [0.05, 0.12],
  [0.2, 0.46],
  [0.1, 0.46],
  [-0.09, 0.14],
  [-0.46, 0.2],
  [-0.12, 0.05],
  [0.04, -0.12],
];

/** The two halves of a gate, and what can happen to each of them. */
interface Half {
  readonly side: Side;
  readonly whole: Bone;
  readonly broken: Bone;
  readonly crack: Bone;
  readonly sign: Bone;
}

/** What is known about a gate. */
export interface GateState {
  /** In front of the gang, in meters. Below 0, it is behind them. */
  readonly z: number;
  readonly broken: Side;
  /** On the page of whoever sees it, and on all of them once it is over. */
  readonly crack: Side;
  /** Whether nobody else sees it, and a sign has to say so. */
  readonly isSecret: boolean;
  /** Which half the safe stands on, and how far that one bends, up to 1. */
  readonly load: Side;
  readonly bend: number;
}

/** Boards over holes that somebody would rather not have dug. */
export class Planks {
  readonly #gates: readonly (readonly Half[])[];

  constructor(pieces: Pieces, count: number) {
    this.#gates = Array.from({ length: count }, () =>
      ([-1, 1] as const).map((side) => ({
        side,
        whole: pieces.add(buildWhole),
        broken: pieces.add(buildBroken),
        crack: pieces.add(buildCrack),
        sign: pieces.add(buildSign),
      })),
    );
  }

  show(states: readonly GateState[]): void {
    this.#gates.forEach((halves, gate) => {
      const state = states[gate];
      for (const { side, whole, broken, crack, sign } of halves) {
        const x = side * (plankWidth / 2 + 0.03);
        const isBroken = state?.broken === side;
        const place = (joint: Bone, isVisible: boolean) => {
          if (!state || !isVisible) return hidePiece(joint);
          const depth = state.load === side ? 0.09 * state.bend : 0;
          joint.position.set(x, -depth, state.z);
          joint.scale.setScalar(1);
        };
        place(whole, !isBroken);
        place(broken, isBroken);
        const hasCrack = !isBroken && state?.crack === side;
        place(crack, hasCrack);
        place(sign, hasCrack && state.isSecret);
        // It is gone before anybody would have to walk through it.
        const size = MathUtils.smoothstep(state?.z ?? 0, 0.7, 1.15);
        if (hasCrack && state.isSecret) sign.scale.setScalar(size);
      }
    });
  }
}

function buildWhole(piece: Thing): void {
  for (const row of [-1, 0, 1]) {
    const board = createBlock(plankWidth, thickness, plankDepth / 3 - 0.02);
    const z = (row * plankDepth) / 3;
    const tint = row === 0 ? "#c48d48" : wood;
    addPart(piece, board, cel(tint), [0, thickness / 2, z]);
    for (const end of [-1, 1]) {
      const nail = createBlock(0.05, 0.02, 0.05);
      const x = end * (plankWidth / 2 - 0.12);
      addPart(piece, nail, cel("#3a2c26"), [x, thickness, z]);
    }
  }
}

function buildCrack(piece: Thing): void {
  const crack = createCutout(crackShape);
  layDown(addDecal(piece, crack, flat(darkness), [0, thickness + 0.008, 0]));
}

/** Right on the plank that it is about. Nobody else gets to see it. */
function buildSign(piece: Thing): void {
  const post = createBlock(0.07, 0.62, 0.06);
  addPart(piece, post, cel("#8d5a2b"), [0, 0.31, 0]);
  const paper = createBlock(0.98, 0.42, 0.05);
  addPart(piece, paper, cel("#f4d01c"), [0, 0.74, 0.03]);
  const style = { size: 0.23, color: darkness, paper: "#f4d01c" };
  // As two words, because there is no paper between them to cut.
  addWord(piece, "NUR", style, [-0.21, 0.74, 0.07]);
  addWord(piece, "DU", style, [0.27, 0.74, 0.07]);
}

/** A hole with a rim of splinters. */
function buildBroken(piece: Thing): void {
  const [x, z] = [plankWidth / 2, plankDepth / 2];
  const hole: FlatPoint[] = [
    [-x, -z],
    [x, -z],
    [x, z],
    [-x, z],
  ];
  layDown(addDecal(piece, createCutout(hole), flat(darkness), [0, 0.014, 0]));
  for (const end of [-1, 1] as const) {
    for (const row of [-1, 0, 1]) {
      const length = 0.32 + ((row + 2 * end + 5) % 3) * 0.13;
      const stump: FlatPoint[] = [
        [0, -0.14],
        [length, -0.05],
        [length * 0.7, 0.02],
        [length * 1.15, 0.08],
        [0, 0.14],
      ];
      const board = layDown(
        addPart(piece, createSlab(stump, thickness), cel(wood), [
          -end * x,
          thickness / 2,
          (row * plankDepth) / 3,
        ]),
      );
      if (end === -1) board.rotation.z = Math.PI;
    }
  }
}
