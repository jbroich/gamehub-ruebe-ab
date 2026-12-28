import {
  type Pallet,
  palletSumo as rules,
} from "../../../shared/minigames/pallet-sumo.ts";
import { hasFallen, type Pawn } from "../../../shared/movement.ts";
import { findFalls } from "../alarm.ts";
import type { Happening, Score } from "../minigame.ts";
import type { Moment } from "../moment.ts";

/**
 * Counts who had to bathe, as soon as everybody has seen it. The server knows it
 * earlier than that: the other one is shown in the past.
 */
export class Baths {
  readonly #pallet: Pallet;
  #seen: number[] | undefined;
  /** The number of the last break that everybody was warned of. */
  readonly #warned: number[] = [];

  constructor(pallet: Pallet) {
    this.#pallet = pallet;
  }

  /** A point for every bath of the other one. */
  readScore(position: number, moment: Moment): Score {
    const value = this.#count(moment)[1 - position] ?? 0;
    return { value, goal: rules.mostBaths };
  }

  findHappenings(moment: Moment, before: Moment): Happening[] {
    return [
      ...findFalls(moment, before, "Abgang!"),
      ...this.#findWarnings(moment),
    ];
  }

  #count({ pawns }: Moment): readonly number[] {
    const { baths } = this.#pallet.details;
    // Whoever joins later has not seen the first ones, but they count.
    const seen = (this.#seen ??= [...baths]);
    pawns.forEach((pawn, position) => {
      // Whoever just managed to hold on never got wet.
      if (hasFallen(pawn)) seen[position] = baths[position] ?? 0;
    });
    return seen;
  }

  /**
   * For whoever stands on what breaks off next. It is too late for that once they
   * are flying already.
   */
  #findWarnings({ phase, pawns, step }: Moment): Happening[] {
    if (phase !== "PLAYING") return [];
    const { breaks } = this.#pallet.details;
    const number = breaks.findIndex((broken) => broken.step > step);
    const next = breaks[number];
    if (!next) return [];
    return pawns.flatMap((pawn, position): Happening[] => {
      const isLost = hasFallen(pawn) || pawn.staggerSteps > 0;
      const isSafe = this.#isCarried(pawn, next.step);
      if (isLost || isSafe || this.#warned[position] === number) return [];
      this.#warned[position] = number;
      return [{ kind: "WARN", position, text: "Knack!" }];
    });
  }

  /** Whether there will still be something below them. */
  #isCarried({ x, z }: Pawn, step: number): boolean {
    const { center, halfWidth, halfDepth } = this.#pallet.arenaAt(step);
    return (
      Math.abs(x - center.x) <= halfWidth && Math.abs(z - center.z) <= halfDepth
    );
  }
}
