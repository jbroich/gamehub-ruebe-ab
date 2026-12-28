import { type Pawn, stepsPerSecond } from "../movement.ts";

/** By whom this pawn was shoved in this very step, if it was. */
export function findShover(
  before: Pawn | undefined,
  pawn: Pawn,
): number | undefined {
  const isNew = pawn.staggerSteps > (before?.staggerSteps ?? 0);
  return isNew ? pawn.shovedBy : undefined;
}

/**
 * Remembers who shoved whom, for games in which that is worth something later,
 * such as when somebody falls off.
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
    moved.forEach((pawn, position) => {
      const by = findShover(before[position], pawn);
      if (by !== undefined) this.#shoves[position] = { by, step };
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
