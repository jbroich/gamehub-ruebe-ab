import type { Bone } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createCylinder, createDisc } from "../shapes/geometries.ts";
import { crateTopY, crateZ, pileDistance } from "./measures.ts";

/** More of them would not fit in front of anybody. */
const mostInPile = 30;
const mostInAir = 14;
const perColumn = 10;
const coin = { radius: 0.105, thickness: 0.05 } as const;
const flightSeconds = 0.42;
const flightGap = 0.035;

/** Where somebody stands. */
interface Place {
  readonly x: number;
  readonly z: number;
}
const nowhere: Place = { x: 0, z: 0 };

/** Some toads on their way between a pile and the crate. */
export interface Payment {
  /** Whose pile it is, by position. */
  readonly position: number;
  readonly count: number;
  /** Since the first one left. */
  readonly seconds: number;
  readonly isComingBack: boolean;
}

/** Coins with a toad on them. The piles say at a glance who is rich. */
export class Toads {
  readonly #piles: readonly (readonly Bone[])[];
  readonly #flying: readonly Bone[];
  readonly #places: readonly Place[];

  constructor(pieces: Pieces, places: readonly Place[]) {
    this.#places = places;
    const createPool = (length: number) =>
      Array.from({ length }, (_, index) => addCoin(pieces, index));
    this.#piles = places.map(() => createPool(mostInPile));
    this.#flying = createPool(mostInAir);
  }

  showPiles(purses: readonly number[]): void {
    this.#piles.forEach((pile, position) => {
      const count = purses[position] ?? 0;
      pile.forEach((joint, index) => {
        if (index >= count) return hidePiece(joint);
        const column = Math.floor(index / perColumn);
        const row = index % perColumn;
        // Nobody stacks money neatly in the middle of the night.
        const shift = 0.012 * Math.sin(index * 7.3 + position);
        const { x, z } = this.#places[position] ?? nowhere;
        joint.position.set(
          x + 0.3 - column * 0.24 + shift,
          (row + 0.5) * coin.thickness,
          z + pileDistance - shift,
        );
        joint.rotation.set(0, index * 1.7, 0);
        joint.scale.setScalar(1);
      });
    });
  }

  showPayment(payment: Payment | undefined): void {
    this.#flying.forEach((joint, index) => {
      if (!payment || index >= payment.count) return hidePiece(joint);
      const share = (payment.seconds - index * flightGap) / flightSeconds;
      if (share <= 0 || share >= 1) return hidePiece(joint);
      const way = payment.isComingBack ? 1 - share : share;
      const { x, z } = this.#places[payment.position] ?? nowhere;
      const from = { x, y: 0.4, z: z + pileDistance };
      joint.position.set(
        from.x * (1 - way),
        from.y + (crateTopY - from.y) * way + 1.5 * way * (1 - way),
        from.z + (crateZ - from.z) * way,
      );
      joint.rotation.set(share * 14 + index, index, 0);
      joint.scale.setScalar(1.15);
    });
  }
}

function addCoin(pieces: Pieces, index: number): Bone {
  return pieces.add((toad) => {
    const { radius, thickness } = coin;
    const color = index % 2 ? "#d9b21a" : palette.acid;
    addPart(toad, createCylinder(radius, radius, thickness, 14), cel(color));
    const face = createDisc(radius * 0.55, 10);
    const place = [0, thickness / 2 + 0.004, 0] as const;
    layDown(addDecal(toad, face, flat("#6b7d1c"), place));
  });
}
