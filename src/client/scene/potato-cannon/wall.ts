import { type Bone, MathUtils } from "three";
import {
  type Knock,
  potatoCannon as rules,
  type Yard,
} from "../../../shared/minigames/potato-cannon.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import type { Shower } from "../minigame/shower.ts";
import { createBlock, createBox, createPanel } from "../shapes/geometries.ts";
import { wall } from "./measures.ts";

const chunkCount = 5;
const chunkDepth = (2 * wall.halfDepth) / chunkCount;
const width = wall.right - wall.left;
const stoneDepth = 0.24;

interface Stone {
  readonly joint: Bone;
  readonly y: number;
  readonly z: number;
}

/** The wall below the cannons, and the stones that hold it together. */
export class Wall {
  readonly #chunks: readonly Bone[];
  readonly #stones: readonly Stone[];
  readonly #dust: Shower;
  #knownCount = 0;
  #hasCollapsed = false;

  constructor(pieces: Pieces, dust: Shower) {
    this.#dust = dust;
    this.#chunks = Array.from({ length: chunkCount }, () =>
      pieces.add(buildChunk),
    );
    const columnCount = Math.ceil(rules.stones / 2);
    const space = (2 * wall.halfDepth - 0.2) / columnCount;
    this.#stones = Array.from({ length: rules.stones }, (_, index) => ({
      joint: pieces.add((stone) => buildStone(stone, space - 0.14)),
      y: 0.4 + (index % 2) * 0.7,
      z: ((index >> 1) + 0.5 - columnCount / 2) * space,
    }));
  }

  /** @returns whether another stone has gone since the last frame. */
  show(yard: Yard, step: number): boolean {
    const knocks = yard.knocksUntil(step);
    const isNews = knocks.length > this.#knownCount;
    this.#showStones(knocks, step);
    const { collapsesAt } = yard;
    const since =
      collapsesAt === undefined || step < collapsesAt
        ? 0
        : (step - collapsesAt) / stepsPerSecond;
    this.#chunks.forEach((chunk, index) => {
      const z = (index + 0.5 - chunkCount / 2) * chunkDepth;
      // One after the other, from the middle to both ends.
      const wait = Math.abs(index - (chunkCount - 1) / 2) * 0.07;
      const share = MathUtils.clamp((since - wait) / 0.55, 0, 1);
      const fall = share * share;
      chunk.position.set(
        wall.left - fall * 0.5,
        -fall * (wall.height - 0.3),
        z,
      );
      chunk.rotation.set(
        (index % 2 ? 0.16 : -0.13) * fall,
        0,
        fall * (0.2 + 0.05 * index),
      );
      chunk.scale.setScalar(1);
    });
    if (since > 0 && !this.#hasCollapsed) {
      this.#hasCollapsed = true;
      for (const { z } of this.#stones) {
        const place = { x: wall.left, y: 0.4, z };
        this.#dust.burst(place, { count: 5, spread: 2.2, rise: 2.4 });
      }
    }
    return isNews;
  }

  /** Every knock takes the stone closest to it, and they fly out one by one. */
  #showStones(knocks: readonly Knock[], step: number): void {
    const left = [...this.#stones];
    const known = this.#knownCount;
    this.#knownCount = knocks.length;
    knocks.forEach((knock, index) => {
      const distance = ({ z, y }: Stone) => Math.abs(z - knock.z) + y * 0.3;
      const [stone] = left.toSorted(
        (one, other) => distance(one) - distance(other),
      );
      if (!stone) return;
      left.splice(left.indexOf(stone), 1);
      const seconds = (step - knock.step) / stepsPerSecond;
      flyOut(stone, seconds);
      if (index >= known) {
        const place = { x: wall.left - 0.2, y: stone.y, z: stone.z };
        this.#dust.burst(place, { count: 8, spread: 1.4, rise: 1.6 });
      }
    });
    for (const { joint, y, z } of left) {
      joint.position.set(wall.left - stoneDepth / 2 + 0.06, y, z);
      joint.rotation.set(0, 0, 0);
      joint.scale.setScalar(1);
    }
  }
}

/** Up, towards the camera and below the ground, where nobody trips over it. */
function flyOut({ joint, y, z }: Stone, seconds: number): void {
  if (seconds > 1.1) return hidePiece(joint);
  joint.position.set(
    wall.left - 0.15 - 2.2 * seconds,
    y + 4.6 * seconds - 7.5 * seconds * seconds,
    z + 1.2 * seconds,
  );
  joint.rotation.set(5 * seconds, 2 * seconds, 7 * seconds);
  joint.scale.setScalar(1);
}

/** Its front is at x = 0, and it stands on the ground. */
function buildChunk(chunk: Thing): void {
  const { height } = wall;
  const body = createBox(width, height - 0.14, chunkDepth, 0.03);
  addPart(chunk, body, cel("#8c4a35"), [width / 2, (height - 0.14) / 2, 0]);
  const top = createBox(width + 0.24, 0.16, chunkDepth, 0.03);
  addPart(chunk, top, cel(palette.concrete), [width / 2, height - 0.08, 0]);
  // Behind the stones, it is dark.
  const hole = addDecal(
    chunk,
    createPanel(chunkDepth, height - 0.2),
    flat("#2a1622"),
    [-0.005, height / 2 - 0.06, 0],
  );
  hole.rotation.y = -Math.PI / 2;
  // The end that everybody can see is made of bricks.
  for (const [x, y, length] of [
    [0.5, 0.3, 0.42],
    [1.4, 0.55, 0.36],
    [2.5, 0.32, 0.46],
    [0.9, 0.85, 0.4],
    [2, 1.05, 0.38],
    [3.1, 0.8, 0.4],
    [0.35, 1.15, 0.3],
  ] as const) {
    addDecal(chunk, createPanel(length, 0.05), flat("#5e2c28"), [
      x,
      y,
      chunkDepth / 2 + 0.006,
    ]);
  }
}

function buildStone(stone: Thing, length: number): void {
  const shape = createBox(stoneDepth, 0.6, length, 0.05);
  addPart(stone, shape, cel("#d9c79a"));
  const face = -stoneDepth / 2 - 0.004;
  for (const [y, z, size] of [
    [0.1, -0.2, 0.3],
    [-0.12, 0.18, 0.22],
  ] as const) {
    const mark = createPanel(size, 0.035);
    const place = [face, y, z] as const;
    addDecal(stone, mark, flat("#8d7a50"), place).rotation.y = -Math.PI / 2;
  }
}

/** Crumbs of the wall. */
export function buildRubble(size: number, color: string) {
  return (piece: Thing) => {
    addPart(piece, createBlock(size, size * 0.8, size * 1.1), cel(color));
  };
}
