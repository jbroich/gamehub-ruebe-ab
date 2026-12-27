import { type Bone, MathUtils } from "three";
import { type BeltItem, shredder } from "../../../shared/minigames/shredder.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBlock, createCylinder } from "../shapes/geometries.ts";
import { teethZ } from "./measures.ts";

export const barrelColors = { body: "#2c93b8", hoop: "#1f5a6c" } as const;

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

function buildCrate(crate: Thing): void {
  const { halfWidth, halfDepth, height } = shredder.crate;
  const [width, depth] = [2 * halfWidth, 2 * halfDepth];
  const thickness = 0.06;
  const inside = createBlock(width * 0.93, height * 0.93, depth * 0.93);
  addPart(crate, inside, cel(palette.oldWood));
  for (const side of [-1, 1]) {
    for (const row of [-1, 0, 1]) {
      const y = row * height * 0.34;
      const boardHeight = height * 0.27;
      const front = createBlock(width, boardHeight, thickness);
      const frontZ = side * (halfDepth - thickness / 2);
      addPart(crate, front, cel(palette.plank), [0, y, frontZ]);
      const flank = createBlock(thickness, boardHeight, depth);
      const flankX = side * (halfWidth - thickness / 2);
      addPart(crate, flank, cel("#b37c40"), [flankX, y, 0]);
    }
    for (const end of [-1, 1]) {
      const post = createBlock(0.15, height, 0.15);
      addPart(crate, post, cel(palette.darkPlank), [
        side * (halfWidth - 0.07),
        0,
        end * (halfDepth - 0.07),
      ]);
    }
  }
  for (let board = 0; board < 4; board++) {
    const lid = createBlock(width, thickness, depth * 0.225);
    addPart(crate, lid, cel(palette.palePlank), [
      0,
      height / 2 - thickness / 2 + 0.005,
      (board - 1.5) * depth * 0.255,
    ]);
  }
}

/** Lies across the belt, so that it rolls. */
function buildBarrel(barrel: Thing): void {
  const { halfWidth, halfDepth: radius } = shredder.barrel;
  const lay = (length: number, thickness: number, color: string, x: number) => {
    const cylinder = createCylinder(thickness, thickness, length, 22);
    addPart(barrel, cylinder, cel(color), [x, 0, 0]).rotation.z = Math.PI / 2;
  };
  lay(2 * halfWidth - 0.02, radius - 0.03, barrelColors.body, 0);
  for (const x of [-1, 0, 1]) {
    lay(0.09, radius, barrelColors.hoop, x * (halfWidth - 0.05));
  }
  // Without anything on it, nobody would see that it rolls.
  for (const [angle, x] of [
    [0, 0.27],
    [2.2, -0.29],
    [4.1, 0.24],
  ] as const) {
    const patch = createBlock(0.3, 0.05, 0.16);
    const reach = radius - 0.035;
    addPart(barrel, patch, cel(palette.acid), [
      x,
      Math.cos(angle) * reach,
      Math.sin(angle) * reach,
    ]).rotation.x = angle;
  }
}
