import type { Bone } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createCutout,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

const streakCount = 34;
const litterCount = 14;
const halfRange = 14;
/** In meters per second, for the strongest wind of the game. */
const streakSpeed = 30;
const litterSpeed = 9;
/** Below this, the air does not even move a leaf. */
const lightAir = 0.04;

interface Passenger {
  readonly joint: Bone;
  readonly start: number;
  readonly y: number;
  readonly z: number;
  readonly pace: number;
}

/** What the wind carries along: strokes, leaves and the market report. */
export class Weather {
  readonly #streaks: readonly Passenger[];
  readonly #litter: readonly Passenger[];
  /** How far the wind has blown since the start. */
  #distance = 0;

  constructor(pieces: Pieces) {
    const { between } = createRandom(77);
    const create = (
      build: (piece: Thing) => void,
      [near, far]: readonly [number, number],
    ): Passenger => ({
      joint: pieces.add(build),
      start: between(0, 2 * halfRange),
      y: between(0.2, 11),
      z: between(near, far),
      pace: between(0.75, 1.25),
    });
    this.#streaks = Array.from({ length: streakCount }, () => {
      const length = between(0.8, 2.6);
      const stroke = createPanel(length, 0.035);
      return create(
        (piece) => addDecal(piece, stroke, flat(palette.bone)),
        [-3, 2.4],
      );
    });
    this.#litter = Array.from({ length: litterCount }, (_, index) =>
      create(index % 3 ? buildLeaf : buildPage, [-2, 2.6]),
    );
  }

  /** @param isCalm Then only the strokes tell about the wind. */
  advance(wind: number, seconds: number, isCalm: boolean): void {
    this.#distance += wind * seconds;
    for (const { joint, start, y, z, pace } of this.#streaks) {
      if (wind < lightAir) {
        hidePiece(joint);
        continue;
      }
      const moved = start + this.#distance * streakSpeed * pace;
      joint.position.set((moved % (2 * halfRange)) - halfRange, y, z);
      joint.scale.set(0.4 + wind, Math.min(1, wind * 1.6), 1);
    }
    for (const { joint, start, y, z, pace } of this.#litter) {
      if (wind < lightAir || isCalm) {
        hidePiece(joint);
        continue;
      }
      const moved = start + this.#distance * litterSpeed * pace * 2;
      const turn = moved * 1.3;
      joint.position.set(
        (moved % (2 * halfRange)) - halfRange,
        y + 0.5 * Math.sin(moved * 0.8),
        z,
      );
      joint.rotation.set(turn, turn * 0.7, turn * 1.2);
      joint.scale.setScalar(Math.min(1, wind * 3));
    }
  }
}

const leaf: FlatPoint[] = [
  [-0.24, 0],
  [-0.08, 0.13],
  [0.12, 0.11],
  [0.27, 0],
  [0.1, -0.12],
  [-0.1, -0.1],
];

function buildLeaf(piece: Thing): void {
  addPart(piece, createCutout(leaf), cel(palette.leaf));
  const vein = createPanel(0.4, 0.02);
  addPart(piece, vein, cel(palette.darkLeaf), [0, 0, 0.005]);
}

/** Yesterday's prices. */
function buildPage(piece: Thing): void {
  addPart(piece, createPanel(0.34, 0.44), cel(palette.bone));
  for (const side of [-1, 1]) {
    for (let line = 0; line < 4; line++) {
      const text = createPanel(0.24, 0.025);
      const y = 0.12 - line * 0.08;
      addPart(piece, text, cel(palette.iron), [0, y, side * 0.004]);
    }
  }
}
