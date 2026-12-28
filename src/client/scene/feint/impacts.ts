import type { Bone } from "three";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createCutout, type FlatPoint } from "../shapes/geometries.ts";

const visibleSeconds = 0.26;
const mostAtOnce = 2;
/** Behind the two, so that nobody has to guess whose fist that was. */
const behindZ = -0.62;

/** Where something landed, and how long ago. */
export interface Mark {
  readonly x: number;
  readonly y: number;
  readonly seconds: number;
  /** 1 is a blow without much behind it. */
  readonly size: number;
  readonly isBlocked: boolean;
}

/** A jagged star for a hit, a cool ring of sparks for a block. */
export class Impacts {
  readonly #hits: readonly Bone[];
  readonly #sparks: readonly Bone[];

  constructor(pieces: Pieces) {
    const createPool = (outer: string, inner: string, tips: number) =>
      Array.from({ length: mostAtOnce }, () =>
        pieces.add((star) => {
          const edge = createCutout(createStar(tips, 0.52, 0.27));
          addPart(star, edge, flat(outer)).castShadow = false;
          const middle = createCutout(createStar(tips, 0.33, 0.18));
          addDecal(star, middle, flat(inner), [0, 0, 0.01]);
        }),
      );
    this.#hits = createPool(palette.red, palette.lampLight, 9);
    this.#sparks = createPool(palette.blue, palette.bone, 12);
  }

  show(marks: readonly Mark[]): void {
    this.#showAll(
      this.#hits,
      marks.filter(({ isBlocked }) => !isBlocked),
    );
    this.#showAll(
      this.#sparks,
      marks.filter(({ isBlocked }) => isBlocked),
    );
  }

  #showAll(stars: readonly Bone[], marks: readonly Mark[]): void {
    stars.forEach((star, index) => {
      const mark = marks[index];
      if (!mark || mark.seconds < 0 || mark.seconds > visibleSeconds) {
        return hidePiece(star);
      }
      const share = mark.seconds / visibleSeconds;
      star.position.set(mark.x, mark.y, behindZ);
      star.rotation.z = index * 0.4 + share * 0.5;
      star.scale.setScalar(mark.size * (1 + Math.sqrt(share)));
    });
  }
}

/** Every second tip is shorter, because nobody measures a blow. */
function createStar(tips: number, outer: number, inner: number): FlatPoint[] {
  return Array.from({ length: 2 * tips }, (_, corner) => {
    const angle = (corner * Math.PI) / tips;
    const tip = corner % 4 === 0 ? outer : outer * 0.78;
    const reach = corner % 2 === 1 ? inner : tip;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
  });
}
