import {
  findTremble,
  isCaught,
  readDial,
  readSpin,
  type SafeCrackerDetails,
  type SafeCrackerSecrets,
} from "../../../shared/minigames/safe-cracker.ts";
import type { Pawn } from "../../../shared/movement.ts";

/**
 * What this page knows about both locks: how many bolts are open, and as soon as
 * the own dial is close enough, how much its needle trembles.
 */
export class Locks {
  #details: SafeCrackerDetails;
  #catchesAt: number | undefined;
  /** The position of this player, or -1 for whoever only watches. */
  readonly own: number;

  constructor(details: SafeCrackerDetails, secrets?: SafeCrackerSecrets) {
    this.#details = details;
    this.#catchesAt = secrets?.catchesAt;
    this.own = secrets?.position ?? -1;
  }

  update(details: SafeCrackerDetails, secrets?: SafeCrackerSecrets): void {
    this.#details = details;
    this.#catchesAt = secrets?.catchesAt;
  }

  countOf(position: number): number {
    return this.#details.opened[position]?.count ?? 0;
  }

  /** In which step the last bolt sprang open. */
  openedAt(position: number): number | undefined {
    const lock = this.#details.opened[position];
    return lock && lock.count > 0 ? lock.at : undefined;
  }

  /** From 0 to 1. Nobody hears anything at the safe of the other one. */
  trembleOf(position: number, dial: number): number {
    if (position !== this.own || this.#catchesAt === undefined) return 0;
    return findTremble(dial, this.#catchesAt);
  }

  /** Whether the bolt springs open if nobody touches the dial now. */
  hasCaughtAt(position: number, pawn: Pawn): boolean {
    if (position !== this.own || this.#catchesAt === undefined) return false;
    return readSpin(pawn) === 0 && isCaught(readDial(pawn), this.#catchesAt);
  }
}
