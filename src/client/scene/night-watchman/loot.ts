import type { Bone } from "three";
import type { NightWatchmanDetails } from "../../../shared/minigames/night-watchman.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { headingOf } from "../figures/follow-pawn.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCone,
  createCutout,
  createCylinder,
} from "../shapes/geometries.ts";
import { leftWallX } from "./measures.ts";

/** Nobody carries more out of here in 40 seconds, not even six together. */
const mostSafe = 18;
const perRow = 6;

/** Sacks full of money: on backs, on the floor and in safety. */
export class Loot {
  readonly #carried: readonly Bone[];
  readonly #dropped: readonly Bone[];
  readonly #safe: readonly Bone[];

  constructor(pieces: Pieces, figureCount: number) {
    const pool = (count: number) =>
      Array.from({ length: count }, () => pieces.add(buildSack));
    this.#carried = pool(figureCount);
    this.#dropped = pool(figureCount * 2);
    this.#safe = pool(mostSafe);
  }

  show(
    { thieves, dropped }: NightWatchmanDetails,
    pawns: readonly Pawn[],
    turnToCamera: number,
    time: number,
  ): void {
    this.#carried.forEach((sack, position) => {
      const pawn = pawns[position];
      if (!pawn || !thieves[position]?.hasLoot) return hidePiece(sack);
      // Over the shoulder, and it swings with every step.
      const heading = headingOf(pawn);
      const seen = heading - turnToCamera * Math.sin(heading);
      const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
      const swing = 0.12 * Math.min(1, speed / 3) * Math.sin(time * 13);
      sack.position.set(
        pawn.x - Math.sin(seen) * 0.52 + Math.cos(seen) * 0.16,
        pawn.y + 0.72,
        pawn.z - Math.cos(seen) * 0.52 - Math.sin(seen) * 0.16,
      );
      sack.rotation.set(-0.35 + swing, seen, swing);
      sack.scale.setScalar(0.92);
    });
    this.#dropped.forEach((sack, index) => {
      const place = dropped[index];
      if (!place) return hidePiece(sack);
      sack.position.set(place.x, 0, place.z);
      sack.rotation.set(0, place.x * 5, 0.12);
      // Calls for somebody to pick it up.
      sack.scale.setScalar(1.05 + 0.08 * Math.sin(time * 7));
    });
    const count = thieves.reduce((sum, { bags }) => sum + bags, 0);
    this.#safe.forEach((sack, index) => {
      if (index >= count) return hidePiece(sack);
      const row = Math.floor(index / perRow);
      const column = index % perRow;
      sack.position.set(
        leftWallX + 0.35 + 0.12 * (row % 2),
        row * 0.42,
        -2.5 + column * 0.62 + (row % 2) * 0.3,
      );
      sack.rotation.set(0, index * 1.7, (index % 3) * 0.08 - 0.08);
      sack.scale.setScalar(0.82);
    });
  }
}

/** Stands at 0. Tied at the top, and never quite shut. */
export function buildSack(sack: Thing): void {
  const linen = cel("#e2d3a4");
  const belly = addPart(sack, createBall(0.33, 14, 10), linen, [0, 0.3, 0]);
  belly.scale.set(1.08, 0.96, 0.96);
  addPart(sack, createCylinder(0.1, 0.24, 0.16, 12), linen, [0, 0.6, 0]);
  addPart(
    sack,
    createCylinder(0.11, 0.11, 0.06, 12),
    cel(palette.red),
    [0, 0.69, 0],
  );
  const top = createCone(0.19, 0.2, 9);
  addPart(sack, top, linen, [0, 0.8, 0]).rotation.x = Math.PI;
  for (const [x, z, turn] of [
    [-0.05, 0.02, 0.35],
    [0.08, -0.03, -0.45],
  ] as const) {
    const note = createBlock(0.17, 0.2, 0.012);
    addPart(sack, note, cel(palette.leaf), [x, 0.92, z]).rotation.z = turn;
  }
  // A bolt, the same as on every pad that pays.
  const bolt = createCutout([
    [0.05, 0.17],
    [-0.11, -0.02],
    [-0.01, -0.02],
    [-0.05, -0.17],
    [0.11, 0.03],
    [0.01, 0.03],
  ]);
  const paint = flat(palette.ink, { isPulledForward: true });
  addDecal(sack, bolt, paint, [0, 0.31, 0.335]);
}
