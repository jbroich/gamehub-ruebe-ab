import { readTray, wayOf } from "../../../shared/minigames/tray-ride.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Score } from "../minigame.ts";
import type { Moment } from "../moment.ts";

/** In meters. Nobody is ahead by the rim of a tray. */
const clearLead = 0.7;

/**
 * Who is first, second and so on. Two who slide side by side do not change places
 * in every frame: whoever was ahead stays it, until the other one really is.
 */
export class Places {
  /** Whether the first one is ahead of the second one, by their positions. */
  readonly #isAhead = new Set<string>();
  #seen: Moment | undefined;

  placeOf(position: number, moment: Moment): number {
    this.#watch(moment);
    const others = [...moment.pawns.keys()];
    return (
      1 +
      others.filter((other) => this.#isAhead.has(`${other} ${position}`)).length
    );
  }

  /** Everybody begins with nothing, and every place that is lost costs one. */
  readScore(position: number, moment: Moment): Score {
    const place = this.placeOf(position, moment);
    return { value: 1 - place, text: `${place}.` };
  }

  #watch(moment: Moment): void {
    if (moment === this.#seen) return;
    this.#seen = moment;
    const ways = moment.pawns.map(findWay);
    ways.forEach((way, position) => {
      ways.forEach((other, index) => {
        const key = `${position} ${index}`;
        if (way > other + clearLead) this.#isAhead.add(key);
        else if (way < other) this.#isAhead.delete(key);
      });
    });
  }
}

/** Whoever has arrived stays where they are, however far they slide on. */
function findWay(pawn: Pawn): number {
  const { place } = readTray(pawn);
  return place > 0 ? 1e6 - place * 10 : wayOf(pawn);
}
