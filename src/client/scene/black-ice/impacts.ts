import type { Bone, Quaternion } from "three";
import type { IceBlock } from "../../../shared/minigames/black-ice.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createCutout,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";

/** One block has met another one. */
export interface Impact {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** By how much its speed has changed, in meters per second. */
  readonly strength: number;
}

const flashSeconds = 0.16;
const flashCount = 6;

/** A jagged star where two blocks have met, for the blink of an eye. */
export class Flashes {
  readonly #flashes: readonly { joint: Bone; age: number; size: number }[];
  #next = 0;

  constructor(pieces: Pieces) {
    this.#flashes = Array.from({ length: flashCount }, () => ({
      joint: pieces.add(buildFlash),
      age: Infinity,
      size: 1,
    }));
  }

  add({ x, y, z, strength }: Impact): void {
    const flash = this.#flashes[this.#next];
    this.#next = (this.#next + 1) % flashCount;
    if (!flash) return;
    flash.age = 0;
    flash.size = Math.min(1.5, 0.5 + strength * 0.16);
    flash.joint.position.set(x, y + 0.35, z);
  }

  /** @param towardsCamera How the camera is turned, so that it stays flat. */
  advance(seconds: number, towardsCamera: Quaternion): void {
    for (const flash of this.#flashes) {
      const { joint, age, size } = flash;
      if (age > flashSeconds) {
        hidePiece(joint);
        continue;
      }
      // Largest right at the beginning.
      joint.scale.setScalar(size * (1 - 0.5 * (age / flashSeconds)));
      joint.quaternion.copy(towardsCamera);
      flash.age += seconds;
    }
  }
}

function buildFlash(flash: Thing): void {
  const star = (size: number): FlatPoint[] =>
    Array.from({ length: 16 }, (_, corner) => {
      const angle = (corner / 16) * 2 * Math.PI;
      const long = corner % 4 === 0 ? 1 : 0.72;
      const radius = size * (corner % 2 ? 0.42 : long);
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    });
  for (const [size, color, layer] of [
    [0.62, palette.ink, 0],
    [0.54, "#ffffff", 0.01],
    [0.3, palette.acid, 0.02],
  ] as const) {
    addDecal(flash, createCutout(star(size)), flat(color), [0, 0, layer]);
  }
}

const markCount = 90;
/** From one scratch to the next one, in meters. */
const markDistance = 0.2;
const markSeconds = 1.1;
/** Slower than this, a block leaves nothing behind. */
const slowestScratch = 0.6;

/** What a block leaves behind on the ice. */
export class Trails {
  readonly #marks: readonly { joint: Bone; age: number; length: number }[];
  /** Where every block has left its last scratch. */
  readonly #latest = new Map<number, { x: number; z: number }>();
  #next = 0;

  constructor(pieces: Pieces) {
    this.#marks = Array.from({ length: markCount }, () => ({
      joint: pieces.add((mark) => {
        // Two thin lines, one for each edge of the block. One meter long.
        for (const x of [-0.2, 0.2]) {
          const scratch = createPanel(0.045, 1);
          const place = [x, 0.012, 0] as const;
          layDown(addDecal(mark, scratch, flat("#f4fdff"), place));
        }
      }),
      age: Infinity,
      length: 0,
    }));
  }

  /** @param blocks Nothing, as soon as the plate leans over. */
  advance(blocks: readonly IceBlock[], seconds: number): void {
    for (const { id, x, y, z, velocityX, velocityZ } of blocks) {
      const speed = Math.hypot(velocityX, velocityZ);
      const last = this.#latest.get(id);
      if (y !== 0 || speed < slowestScratch) {
        this.#latest.delete(id);
        continue;
      }
      const length = last ? Math.hypot(x - last.x, z - last.z) : 0;
      if (last && length < markDistance) continue;
      this.#latest.set(id, { x, z });
      const mark = this.#marks[this.#next];
      this.#next = (this.#next + 1) % markCount;
      if (!mark || !last) continue;
      mark.age = 0;
      mark.length = length;
      mark.joint.position.set((x + last.x) / 2, 0, (z + last.z) / 2);
      mark.joint.rotation.set(0, Math.atan2(velocityX, velocityZ), 0);
    }
    const isCleared = blocks.length === 0;
    if (isCleared) this.#latest.clear();
    for (const mark of this.#marks) {
      mark.age = isCleared ? Infinity : mark.age + seconds;
      // The ice closes again from the back to the front.
      if (mark.age > markSeconds) hidePiece(mark.joint);
      else mark.joint.scale.set(1, 1, mark.length);
    }
  }
}
