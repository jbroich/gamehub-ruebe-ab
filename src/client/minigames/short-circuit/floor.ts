import {
  type CircuitRound,
  findSchedule,
  moveAcross,
  type ShortCircuitDetails,
} from "../../../shared/minigames/short-circuit.ts";
import type { MovePawns } from "../../../shared/movement.ts";

const nothing: ReadonlySet<number> = new Set();

/**
 * What this page knows about the floor. The server says which plates are live as
 * soon as they light up, but the page shows everything a little later. So it has
 * to keep them until they go dark here as well, and forgets them then.
 */
export class Floor {
  #details: ShortCircuitDetails;
  #flash: { round: CircuitRound; plates: ReadonlySet<number> } | undefined;

  constructor(details: ShortCircuitDetails) {
    this.#details = details;
    this.update(details);
  }

  get round(): CircuitRound {
    return this.#details.round;
  }

  /** Whether the game is over, and with it the danger. */
  get isOff(): boolean {
    return this.#details.isOff === true;
  }

  update(details: ShortCircuitDetails): void {
    this.#details = details;
    const { round, live } = details;
    if (live) this.#flash = { round, plates: new Set(live) };
  }

  readonly move: MovePawns = (pawns, inputs, step) =>
    moveAcross(pawns, inputs, step, this.#details);

  /** Which plates show that they are live. */
  litAt(seenStep: number): ReadonlySet<number> {
    if (!this.#flash || this.isOff) return nothing;
    const { round, plates } = this.#flash;
    if (seenStep >= findSchedule(round).darkAt) this.#flash = undefined;
    else if (seenStep >= round.startsAt) return plates;
    return nothing;
  }
}
