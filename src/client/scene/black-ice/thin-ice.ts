import type { Bone } from "three";
import {
  blackIce as rules,
  type IceBlock,
} from "../../../shared/minigames/black-ice.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createCutout, type FlatPoint } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

/** So many blocks can break through at the same time. */
const count = 12;
/** So long, a hole needs to freeze over again. */
const freezingSeconds = 1.6;

interface Hole {
  readonly joint: Bone;
  /** Which block has made it, and how long ago. */
  id: number;
  age: number;
}

/** Cracks below whatever lies on thin ice, and the holes they leave. */
export class ThinIce {
  readonly #cracks: readonly Bone[];
  readonly #holes: readonly Hole[];
  #next = 0;

  constructor(pieces: Pieces) {
    const range = Array.from({ length: count }, (_, index) => index);
    this.#cracks = range.map((index) =>
      pieces.add((crack) => buildCrack(crack, index)),
    );
    this.#holes = range.map((index) => ({
      joint: pieces.add((hole) => buildHole(hole, index)),
      id: -1,
      age: Infinity,
    }));
  }

  /** @returns where the ice has just broken. */
  show(blocks: readonly IceBlock[], seconds: number): IceBlock[] {
    this.#cracks.forEach((crack, index) => {
      const block = blocks.filter(({ creaks, y }) => creaks > 0 && y === 0)[
        index
      ];
      if (!block) return hidePiece(crack);
      crack.position.set(block.x, 0.004, block.z);
      const share = Math.min(1, block.creaks / rules.creaking);
      crack.scale.set(0.5 + 0.5 * share, 1, 0.5 + 0.5 * share);
    });
    const known = this.#holes.map(({ id }) => id);
    const broken = blocks.filter(
      ({ id, creaks, y }) => creaks > 0 && y < 0 && !known.includes(id),
    );
    for (const { id, x, z } of broken) {
      const hole = this.#holes[this.#next];
      this.#next = (this.#next + 1) % count;
      if (!hole) continue;
      Object.assign(hole, { id, age: 0 });
      hole.joint.position.set(x, 0.005, z);
    }
    for (const hole of this.#holes) {
      hole.age += seconds;
      const left = 1 - hole.age / freezingSeconds;
      if (left > 0) hole.joint.scale.set(left ** 0.4, 1, left ** 0.4);
      else {
        hidePiece(hole.joint);
        // The next game counts its blocks from the beginning.
        if (hole.age > 2 * freezingSeconds) hole.id = -1;
      }
    }
    return broken;
  }
}

/** Runs away from the block in all directions. */
function buildCrack(crack: Thing, seed: number): void {
  const { between } = createRandom(seed + 5);
  const arms = 7;
  for (let arm = 0; arm < arms; arm++) {
    const angle = ((arm + between(-0.25, 0.25)) / arms) * 2 * Math.PI;
    const length = between(0.72, 1.05);
    const width = 0.05;
    const [across, along] = [-Math.sin(angle), Math.cos(angle)];
    const at = (distance: number, side: number): FlatPoint => [
      Math.cos(angle) * distance + across * side,
      Math.sin(angle) * distance + along * side,
    ];
    const corners = [
      at(0.3, -width),
      at(length * 0.6, -width * 0.4),
      at(length, 0),
      at(length * 0.6, width * 0.9),
      at(0.3, width),
    ];
    const paint = flat(palette.navy, { isPulledForward: true });
    layDown(addDecal(crack, createCutout(corners), paint));
  }
}

function buildHole(hole: Thing, seed: number): void {
  const { between } = createRandom(seed + 21);
  const reaches = Array.from({ length: 9 }, () => between(0.85, 1.15));
  for (const [size, color, height] of [
    [0.52, palette.ink, 0],
    [0.46, palette.water, 0.001],
  ] as const) {
    const corners = reaches.map((reach, corner): FlatPoint => {
      const angle = (corner / reaches.length) * 2 * Math.PI;
      return [Math.cos(angle) * size * reach, Math.sin(angle) * size * reach];
    });
    const paint = flat(color, { isPulledForward: true });
    layDown(addDecal(hole, createCutout(corners), paint, [0, height, 0]));
  }
}
