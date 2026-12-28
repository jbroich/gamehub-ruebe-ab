import type { Pawn } from "../../shared/movement.ts";

/**
 * Everything as it was a while ago, because nobody sees faster than that. People
 * need about ten steps until they do something about what they see.
 */
export class BotMemory {
  readonly #reaction: number;
  readonly #seen: (readonly Pawn[])[] = [];

  constructor(reaction: number) {
    this.#reaction = Math.round(reaction);
  }

  /** Has to be called once in every step. */
  look(pawns: readonly Pawn[]): readonly Pawn[] {
    this.#seen.push(pawns);
    if (this.#seen.length > this.#reaction + 1) this.#seen.shift();
    return this.#seen[0] ?? pawns;
  }
}
