import { type Bone, MathUtils } from "three";
import type { Side } from "../../../shared/minigames/mole.ts";
import { cel, flat } from "../ink/paint.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBlock,
  createCutout,
  createDisc,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { plankDepth, plankWidth } from "./measures.ts";

const wood = "#d29a52";
const darkness = "#0d0912";
const danger = "#e5341c";
const paper = "#efe4c8";
const thickness = 0.05;
/** Paint lies on the boards, one coat above the other. */
const paintHeights = [thickness + 0.008, thickness + 0.016] as const;

/** The two halves of a gate, and what can happen to each of them. */
interface Half {
  readonly side: Side;
  readonly whole: Bone;
  readonly broken: Bone;
  readonly rotten: Bone;
  readonly unknown: Bone;
}

/** What is known about a gate. */
export interface GateState {
  /** How far it is in front of the middle of the scene, in meters. */
  readonly z: number;
  readonly broken: Side;
  /** On the page of whoever sees it, and on all of them once it is over. */
  readonly rotten: Side;
  /** Whether both halves ask which one it is. */
  readonly isUnknown: boolean;
  /** Which half the safe stands on, and how far that one bends, up to 1. */
  readonly load: Side;
  readonly bend: number;
}

/**
 * Boards over holes that somebody would rather not have dug. There are only three
 * things to tell apart: a red cross for rotten, a question mark, and a hole.
 */
export class Planks {
  readonly #gates: readonly (readonly Half[])[];

  constructor(pieces: Pieces, count: number) {
    this.#gates = Array.from({ length: count }, () =>
      ([-1, 1] as const).map((side) => ({
        side,
        whole: pieces.add(buildWhole),
        broken: pieces.add(buildBroken),
        rotten: pieces.add(buildCross),
        unknown: pieces.add(buildQuestion),
      })),
    );
  }

  /** @param states Without one, there are no planks at all. */
  show(states: readonly (GateState | undefined)[]): void {
    this.#gates.forEach((halves, gate) => {
      const state = states[gate];
      for (const { side, whole, broken, rotten, unknown } of halves) {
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
        place(rotten, !isBroken && state?.rotten === side);
        place(unknown, state?.isUnknown === true);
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

/** Covers all of the boards, so that nobody has to look for it. */
function buildCross(piece: Thing): void {
  const [below, above] = paintHeights;
  const [x, z] = [plankWidth / 2 - 0.03, plankDepth / 2 - 0.03];
  const ground = createCutout(rectangle(x, z));
  layDown(addDecal(piece, ground, flat(danger), [0, below, 0]));
  const [reachX, reachZ, half] = [x - 0.4, z - 0.1, 0.24];
  for (const turn of [-1, 1]) {
    const bar: FlatPoint[] = [
      [-reachX - half, -turn * reachZ],
      [-reachX + half, -turn * reachZ],
      [reachX + half, turn * reachZ],
      [reachX - half, turn * reachZ],
    ];
    const corners = turn === 1 ? bar : bar.toReversed();
    layDown(addDecal(piece, createCutout(corners), flat(paper), [0, above, 0]));
  }
}

/** As deep as the boards, because the camera looks at it from the side. */
const hook: readonly FlatPoint[] = [
  [-0.42, 0.3],
  [-0.36, 0.52],
  [-0.12, 0.64],
  [0.18, 0.64],
  [0.4, 0.5],
  [0.44, 0.26],
  [0.3, 0.06],
  [0.13, -0.04],
  [0.13, -0.24],
  [-0.13, -0.24],
  [-0.13, 0.08],
  [0.08, 0.18],
  [0.16, 0.3],
  [0.08, 0.42],
  [-0.08, 0.42],
  [-0.16, 0.3],
];

function buildQuestion(piece: Thing): void {
  const [, height] = paintHeights;
  layDown(addDecal(piece, createCutout(hook), flat(darkness), [0, height, 0]));
  const dot = createDisc(0.15, 14);
  layDown(addDecal(piece, dot, flat(darkness), [0, height, 0.5]));
}

/** A hole with a rim of splinters. */
function buildBroken(piece: Thing): void {
  const [x, z] = [plankWidth / 2, plankDepth / 2];
  const hole = createCutout(rectangle(x, z));
  layDown(addDecal(piece, hole, flat(darkness), [0, 0.014, 0]));
  for (const end of [-1, 1] as const) {
    for (const row of [-1, 0, 1]) {
      const length = 0.32 + ((row + 2 * end + 5) % 3) * 0.13;
      const stump: FlatPoint[] = [
        [0, -0.2],
        [length, -0.08],
        [length * 0.7, 0.03],
        [length * 1.15, 0.12],
        [0, 0.2],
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

function rectangle(x: number, z: number): FlatPoint[] {
  return [
    [-x, -z],
    [x, -z],
    [x, z],
    [-x, z],
  ];
}

/** Shows on which planks the safe will stand if everybody goes on like this. */
export class Track {
  readonly #lane: Bone;
  readonly #frame: Bone;
  #goal = 0;

  constructor(pieces: Pieces, safeWidth: number) {
    this.#lane = pieces.add((lane) => buildLane(lane, safeWidth));
    this.#frame = pieces.add((frame) => buildFrame(frame, safeWidth));
  }

  /** @param to Where it ends, or undefined if the safe stands still. */
  show(
    from: { readonly x: number; readonly z: number },
    to: { readonly x: number; readonly z: number } | undefined,
    seconds: number,
  ): void {
    if (!to || to.z - from.z < 0.3) {
      this.#goal = from.x;
      hidePiece(this.#lane);
      return hidePiece(this.#frame);
    }
    this.#goal = MathUtils.damp(this.#goal, to.x, 14, seconds);
    const [aside, ahead] = [this.#goal - from.x, to.z - from.z];
    this.#frame.scale.setScalar(1);
    this.#frame.position.set(this.#goal, 0, to.z);
    this.#lane.position.set(from.x, 0, from.z);
    this.#lane.rotation.set(0, Math.atan2(aside, ahead), 0);
    this.#lane.scale.set(1, 1, Math.hypot(aside, ahead));
  }
}

const yellow = "#f4d01c";
const [laneHeight, frameHeight] = [0.03, thickness + 0.03];

/** One meter long, to be stretched. */
function buildLane(lane: Thing, width: number): void {
  for (const side of [-1, 1]) {
    const rail = createCutout(rectangle(0.045, 0.5));
    const x = side * (width / 2 - 0.05);
    layDown(addDecal(lane, rail, flat(yellow), [x, laneHeight, 0.5]));
  }
}

function buildFrame(frame: Thing, width: number): void {
  const [x, z, edge] = [width / 2, plankDepth / 2 - 0.06, 0.12];
  for (const [centerX, centerZ, halfX, halfZ] of [
    [0, -z, x, edge / 2],
    [0, z, x, edge / 2],
    [-x + edge / 2, 0, edge / 2, z],
    [x - edge / 2, 0, edge / 2, z],
  ] as const) {
    const bar = createCutout(rectangle(halfX, halfZ));
    const place = [centerX, frameHeight, centerZ] as const;
    layDown(addDecal(frame, bar, flat(yellow), place));
  }
}
