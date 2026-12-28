import { hasFallen } from "../../shared/movement.ts";
import type { Score } from "./minigame.ts";
import type { Moment } from "./moment.ts";

/**
 * The score of every game in which the last one wins: how many of the others are
 * already gone. So whenever somebody goes out, everybody sees that they are one
 * step closer, and whoever is out keeps what they had.
 */
export class Outlived {
  /** How many were gone before them, by the position of whoever is out. */
  readonly #kept = new Map<number, number>();
  #seen: Moment | undefined;

  readScore(position: number, moment: Moment): Score {
    this.#watch(moment);
    const value = this.#kept.get(position) ?? this.#kept.size;
    return { value, goal: moment.pawns.length - 1 };
  }

  /** Whoever goes out at the same time has outlived the same number. */
  #watch(moment: Moment): void {
    if (moment === this.#seen) return;
    this.#seen = moment;
    const count = this.#kept.size;
    moment.pawns.forEach((pawn, position) => {
      if (hasFallen(pawn) && !this.#kept.has(position)) {
        this.#kept.set(position, count);
      }
    });
  }
}
