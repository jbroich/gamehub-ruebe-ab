import type { Collapse } from "../../../shared/minigames/crate-craze.ts";
import {
  crateSizes,
  type CrateKind,
} from "../../../shared/minigames/crate-tower.ts";
import { toppleOver, type Fall } from "../toppling.ts";

/** A crate that is on its way down, relative to the foot of its tower. */
export interface FallingCrate extends Fall {
  readonly kind: CrateKind;
}

/** Everything that broke off turns around the edge it rested on. */
export function topple({ pieces, side }: Collapse): FallingCrate[] {
  const [lowest] = pieces;
  if (!lowest) return [];
  const hinge = {
    x: lowest.seat.x + side * crateSizes[lowest.kind].halfWidth * 0.8,
    y: lowest.seat.y,
  };
  const seats = pieces.map(({ seat }) => seat);
  return toppleOver(seats, hinge, side).flatMap((fall, index) => {
    const piece = pieces[index];
    return piece ? [{ ...fall, kind: piece.kind }] : [];
  });
}
