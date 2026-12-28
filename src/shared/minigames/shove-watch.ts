import { type Pawn, shoveCoolDown, stepsPerSecond } from "../movement.ts";
import { findDistance } from "./circle.ts";

/** A shove reaches less far, but a connection may be slow. */
const farthestShove = 3;

/**
 * Remembers who shoved whom, for games in which that is worth something. The
 * rules of movement do not tell, but it is easy to see: one pawn has just used
 * its shove, and another one staggers.
 */
export class ShoveWatch {
  readonly #creditSteps: number;
  readonly #shoves: ({ by: number; step: number } | undefined)[] = [];

  /** @param creditSeconds So long, whatever happens is the fault of the shove. */
  constructor(creditSeconds: number) {
    this.#creditSteps = creditSeconds * stepsPerSecond;
  }

  /** Has to be called with the pawns before and after every step. */
  watch(before: readonly Pawn[], moved: readonly Pawn[], step: number): void {
    const shovers = [...moved.keys()].filter(
      (at) =>
        moved[at]?.shoveCoolDownSteps === shoveCoolDown &&
        (before[at]?.shoveCoolDownSteps ?? 0) < shoveCoolDown,
    );
    if (shovers.length === 0) return;
    moved.forEach((pawn, position) => {
      const isHit = pawn.staggerSteps > (before[position]?.staggerSteps ?? 0);
      if (!isHit) return;
      const wayTo = (shover: number) =>
        findDistance(moved[shover] as Pawn, pawn);
      const [closest] = shovers
        .filter((shover) => shover !== position)
        .filter((shover) => wayTo(shover) < farthestShove)
        .toSorted((one, other) => wayTo(one) - wayTo(other));
      if (closest !== undefined) this.#shoves[position] = { by: closest, step };
    });
  }

  /** Whose fault it is if something happens to somebody. Only told once. */
  takeCulprit(position: number, step: number): number | undefined {
    const shove = this.#shoves[position];
    this.#shoves[position] = undefined;
    return shove && step - shove.step <= this.#creditSteps
      ? shove.by
      : undefined;
  }
}
