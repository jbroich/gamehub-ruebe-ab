import type { Bone, Object3D } from "three";
import { ingredients } from "../../../shared/minigames/last-order.ts";
import { cel } from "../ink/paint.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { foodBuilders } from "./food.ts";

/** Counters, heads, the floor, the air: nobody ever sees more of one kind. */
const foodCount = 16;
const ghostCount = 6;

/**
 * Enough of everything for a whole evening. Every frame takes what it needs and
 * puts it somewhere, and whatever is left over stays hidden.
 */
export class Pantry {
  readonly #food: readonly (readonly Bone[])[];
  readonly #ghosts: readonly (readonly Bone[])[];
  #taken: { food: number[]; ghosts: number[] } = { food: [], ghosts: [] };

  constructor(pieces: Pieces) {
    const ghost = cel("#c3b48f");
    const fill = (
      count: number,
      build: (food: Object3D, kind: number) => void,
    ) =>
      ingredients.map((_, kind) =>
        Array.from({ length: count }, () =>
          pieces.add((piece) => build(piece, kind)),
        ),
      );
    const builderOf = (kind: number) =>
      foodBuilders[ingredients[kind] ?? "FISH"];
    this.#food = fill(foodCount, (food, kind) => builderOf(kind)(food));
    this.#ghosts = fill(ghostCount, (food, kind) =>
      builderOf(kind)(food, ghost),
    );
  }

  /** Has to be called before anything of a frame is placed. */
  open(): void {
    this.#taken = {
      food: ingredients.map(() => 0),
      ghosts: ingredients.map(() => 0),
    };
  }

  /** @param isGhost Only its shape, for whatever somebody does not have yet. */
  take(kind: number, isGhost = false): Bone | undefined {
    const [shelves, taken] = isGhost
      ? [this.#ghosts, this.#taken.ghosts]
      : [this.#food, this.#taken.food];
    const joint = shelves[kind]?.[taken[kind] ?? 0];
    if (!joint) return undefined;
    taken[kind] = (taken[kind] ?? 0) + 1;
    joint.scale.setScalar(1);
    joint.rotation.set(0, 0, 0);
    return joint;
  }

  /** And this one after everything has its place. */
  close(): void {
    for (const [shelves, taken] of [
      [this.#food, this.#taken.food],
      [this.#ghosts, this.#taken.ghosts],
    ] as const) {
      shelves.forEach((joints, kind) => {
        for (const joint of joints.slice(taken[kind])) hidePiece(joint);
      });
    }
  }
}
