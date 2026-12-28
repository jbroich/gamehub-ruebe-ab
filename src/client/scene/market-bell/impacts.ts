import type { Bone } from "three";
import type { Pawn } from "../../../shared/movement.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createCutout, type FlatPoint } from "../shapes/geometries.ts";

const impactSeconds = 0.24;

/** A star where a blow has landed, one for each of the two. */
export class Impacts {
  readonly #stars: readonly Bone[];

  constructor(pieces: Pieces) {
    this.#stars = [0, 1].map(() =>
      pieces.add((star) => {
        addPart(star, createCutout(starOf(0.5, 0.25)), flat(palette.red));
        const inner = createCutout(starOf(0.32, 0.17));
        addDecal(star, inner, flat(palette.bone), [0, 0, 0.01]);
      }),
    );
  }

  /** @param ages How many seconds ago somebody was hit, by the position. */
  show(pawns: readonly Pawn[], ages: readonly (number | undefined)[]): void {
    this.#stars.forEach((star, position) => {
      const pawn = pawns[position];
      const age = ages[position];
      if (!pawn || age === undefined || age < 0 || age > impactSeconds) {
        return hidePiece(star);
      }
      // On the side the blow came from, in front of the face.
      star.position.set(pawn.x + pawn.facingX * 0.42, 1.12, pawn.z + 0.75);
      star.rotation.z = position + age * 2;
      star.scale.setScalar(0.7 + 1.1 * (age / impactSeconds));
    });
  }
}

function starOf(outer: number, inner: number): FlatPoint[] {
  const points = 8;
  return Array.from({ length: points * 2 }, (_, corner) => {
    const angle = (corner / points) * Math.PI;
    const tip = corner % 4 === 0 ? outer : outer * 0.75;
    const reach = corner % 2 ? inner : tip;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
  });
}
