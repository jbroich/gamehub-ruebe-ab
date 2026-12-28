import type { Bone, Group } from "three";
import { getaway, vanLength } from "../../../shared/minigames/getaway.ts";
import { flat } from "../ink/paint.ts";
import { addDecal } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import { createCutout } from "../shapes/geometries.ts";

const { slipstream } = getaway;
/** Side, height and where it begins, as a share of the whole way. */
const streaks = [
  [-0.95, 0.12, 0],
  [0.95, 0.12, 0.31],
  [-0.8, 0.75, 0.55],
  [0.8, 0.75, 0.12],
  [-0.95, 0.12, 0.68],
  [0.95, 0.12, 0.85],
  [-0.88, 1.35, 0.27],
  [0.88, 1.35, 0.72],
] as const;

/** The wind along both sides of the place in which a van gets faster. */
export class Slipstream {
  readonly #streaks: readonly Bone[];

  constructor(pieces: Pieces) {
    this.#streaks = streaks.map(() => pieces.add(buildStreak));
  }

  /** @param strength From 0 to 1, how much of it is to be seen. */
  show(x: number, z: number, strength: number, beat: number): void {
    this.#streaks.forEach((streak, index) => {
      const [side, height, start] = streaks[index] ?? [0, 0, 0];
      const share = (start + beat * 0.9) % 1;
      const way = vanLength + share * (slipstream.to - 4);
      streak.position.set(x + side * slipstream.halfWidth, height, z + way);
      // It begins and ends as a point.
      const size = strength * Math.sin(share * Math.PI);
      streak.scale.set(size, 1, size);
    });
  }
}

function buildStreak(streak: Group): void {
  const air = flat("#c9d8d8", { isPulledForward: true });
  const outline = [
    [0, -1.1],
    [0.045, 0.2],
    [0, 1.1],
    [-0.045, 0.2],
  ] as const;
  addDecal(streak, createCutout(outline), air).rotation.x = -Math.PI / 2;
}
