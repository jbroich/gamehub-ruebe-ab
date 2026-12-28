import type { Input } from "../movement.ts";

/**
 * Remembers up to which step everybody has seen everything. Whoever compares
 * moments has to wait with a decision until nobody can answer anymore.
 */
export class Sight {
  readonly #seen: number[];

  constructor(figureCount: number) {
    this.#seen = Array.from({ length: figureCount }, () => 0);
  }

  /** Has to be called once for every step, with all inputs. */
  update(inputs: readonly Input[], step: number): void {
    for (const position of this.#seen.keys()) {
      // Bots see the present, and nobody has to wait for whoever is gone.
      const seen = inputs[position]?.seenStep ?? step;
      this.#seen[position] = Math.max(this.of(position), seen);
    }
  }

  of(position: number): number {
    return this.#seen[position] ?? 0;
  }

  /** Whoever sees everything last. */
  get latest(): number {
    return Math.min(...this.#seen);
  }
}
