import { type Bone, MathUtils } from "three";
import { type BeltItem, shredder } from "../../../shared/minigames/shredder.ts";
import type { Thing } from "../ink/parts.ts";
import { buildBarrel, buildCrate } from "../minigame/goods.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { teethZ } from "./measures.ts";

/** So many rows fit between the blades and where things come from. */
const mostRows = 4;

/** Crates and barrels on the belt, exactly as large as the rules say. */
export class Load {
  readonly #pools: Record<BeltItem["kind"], readonly Bone[]>;

  constructor(pieces: Pieces, halfWidth: number) {
    const laneCount = (2 * halfWidth) / shredder.laneWidth;
    const mostOfAKind = mostRows * (laneCount - shredder.fewestFreeLanes);
    const createPool = (build: (piece: Thing) => void) =>
      Array.from({ length: mostOfAKind }, () => pieces.add(build));
    this.#pools = {
      CRATE: createPool(buildCrate),
      BARREL: createPool(buildBarrel),
    };
  }

  /** @param distance How far the belt has moved, because barrels roll. */
  show(items: readonly BeltItem[], distance: number): void {
    const used = { CRATE: 0, BARREL: 0 };
    for (const item of items) {
      const joint = this.#pools[item.kind][used[item.kind]++];
      if (joint) placeItem(joint, item, distance);
    }
    for (const kind of ["CRATE", "BARREL"] as const) {
      const pool = this.#pools[kind];
      for (let index = used[kind]; index < pool.length; index++) {
        const joint = pool[index];
        if (joint) hidePiece(joint);
      }
    }
  }
}

/**
 * How much of an item the blades already have, from 0 to 1. The rules take it
 * off the belt as soon as it has passed them completely.
 */
export function crushedShareOf({ z, halfDepth }: BeltItem): number {
  const front = z - halfDepth;
  return MathUtils.clamp((teethZ - front) / (2 * halfDepth), 0, 1);
}

function placeItem(joint: Bone, item: BeltItem, distance: number): void {
  const crushed = crushedShareOf(item);
  const height = item.kind === "BARREL" ? item.halfDepth : item.height / 2;
  // The blades shake what they chew, and in the end not much is left of it.
  const shake = crushed > 0 ? Math.sin(distance * 90 + item.id) : 0;
  joint.position.set(
    item.x + shake * 0.03,
    height * (1 - crushed * 0.5),
    item.z,
  );
  joint.scale.set(1, 1 - crushed * 0.55, 1);
  const turn =
    item.kind === "BARREL"
      ? (-distance * (shredder.barrelSpeed - 1)) / item.halfDepth
      : crushed * -0.5;
  joint.rotation.set(turn, 0, shake * 0.06);
}
