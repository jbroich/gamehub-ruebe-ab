import { hasFallen, type Pawn } from "../../shared/movement.ts";
import type { Happening } from "./minigame.ts";
import type { Moment } from "./moment.ts";

/** When somebody has to be warned, and when it is really over again. */
export interface Danger {
  readonly isNear: (pawn: Pawn) => boolean;
  /**
   * Has to ask for a bit more than not being near. Otherwise, whoever stands
   * right at the limit gets warned again and again.
   */
  readonly isOver: (pawn: Pawn) => boolean;
  readonly text: string;
}

/** Tells everybody once that something is about to happen to them. */
export class Alarm {
  readonly #danger: Danger;
  readonly #warned = new Set<number>();

  constructor(danger: Danger) {
    this.#danger = danger;
  }

  findWarnings({ phase, pawns }: Moment): Happening[] {
    if (phase !== "PLAYING") return [];
    const { isNear, isOver, text } = this.#danger;
    return pawns.flatMap((pawn, position) => {
      if (isOver(pawn)) this.#warned.delete(position);
      const isInDanger = !hasFallen(pawn) && isNear(pawn);
      if (!isInDanger || this.#warned.has(position)) return [];
      this.#warned.add(position);
      return [{ kind: "WARN", position, text }];
    });
  }
}

/** Who has just gone down, wherever that leads in their game. */
export function findFalls(
  { pawns }: Moment,
  { pawns: pawnsBefore }: Moment,
  text: string,
): Happening[] {
  return pawns.flatMap((pawn, position) => {
    const before = pawnsBefore[position];
    const isFalling = before && !hasFallen(before) && hasFallen(pawn);
    return isFalling ? [{ kind: "LOSE", position, text }] : [];
  });
}
