import { readSkipping } from "../../../shared/minigames/sausage-rope.ts";
import type { Pawn } from "../../../shared/movement.ts";

export interface Sweep {
  readonly position: number;
  /** In which step the chain was on the ground. */
  readonly sweptAt: number;
}

/**
 * Tells once for everybody that they were swept away. On a bad connection, a page
 * may take back a bump and get it again a moment later, and nobody wants to be
 * told that twice.
 */
export class HitWatch {
  readonly #told: number[] = [];

  /** Has to be called for every frame. */
  look(pawns: readonly Pawn[]): Sweep[] {
    return pawns.flatMap((pawn, position) => {
      const { sweptAt = 0 } = readSkipping(pawn);
      const before = this.#told[position];
      if (before !== undefined && sweptAt <= before) return [];
      this.#told[position] = sweptAt;
      // Whoever opens the page later has missed it.
      return before === undefined ? [] : [{ position, sweptAt }];
    });
  }
}
