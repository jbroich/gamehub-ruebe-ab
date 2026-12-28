import type { Bone } from "three";
import { hidePiece } from "../minigame/pieces.ts";

/** How far behind and ahead of the camera something still has to be there. */
const [behind, ahead] = [13, 17];

interface Placed {
  readonly id: number;
  readonly x: number;
}

/**
 * Shows many things along the way with only a few pieces: whatever is left
 * behind is used again further ahead, where nobody has looked yet.
 */
export class Pool<Thing extends Placed> {
  readonly #things: readonly Thing[];
  readonly #pieces: readonly Bone[];

  /** @param build Adds a piece. The number is for small differences. */
  constructor(things: readonly Thing[], build: (number: number) => Bone) {
    this.#things = things.toSorted((one, other) => one.x - other.x);
    const mostAtOnce = Math.max(
      0,
      ...this.#things.map(
        ({ x }) =>
          things.filter((one) => one.x >= x && one.x <= x + behind + ahead)
            .length,
      ),
    );
    this.#pieces = Array.from({ length: mostAtOnce }, (_, number) =>
      build(number),
    );
  }

  /** @param place Has to put the piece where the thing is. */
  show(focus: number, place: (piece: Bone, thing: Thing) => void): void {
    const count = this.#pieces.length;
    const isUsed = this.#pieces.map(() => false);
    this.#things.forEach((thing, index) => {
      const isNear = thing.x > focus - behind && thing.x < focus + ahead;
      const piece = this.#pieces[index % count];
      if (!isNear || !piece) return;
      isUsed[index % count] = true;
      piece.scale.setScalar(1);
      place(piece, thing);
    });
    this.#pieces.forEach((piece, index) => {
      if (!isUsed[index]) hidePiece(piece);
    });
  }
}
