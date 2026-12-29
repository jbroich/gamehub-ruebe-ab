import {
  countWins,
  findSafeInterval,
  findTremble,
  isCaught,
  readDial,
  readSpin,
  type SafeCrackerDetails,
  type SafeCrackerInterval,
  type SafeCrackerSecrets,
} from "../../../shared/minigames/safe-cracker.ts";
import type { Pair } from "../../../shared/minigames/duel.ts";
import type { Pawn } from "../../../shared/movement.ts";

/**
 * What this page knows about both locks: how many bolts are open, and as soon as
 * a dial is close enough, how much its needle trembles. Also of the other one, or
 * whoever only watches would see two dials that turn for no reason.
 */
export class Locks {
  #details: SafeCrackerDetails;
  /** The position of this player, or -1 for whoever only watches. */
  readonly own: number;

  constructor(details: SafeCrackerDetails, secrets?: SafeCrackerSecrets) {
    this.#details = details;
    this.own = secrets?.position ?? -1;
  }

  update(details: SafeCrackerDetails): void {
    this.#details = details;
  }

  /** What happened between two rounds, or after the last one. */
  findInterval(step: number): SafeCrackerInterval | undefined {
    return findSafeInterval(this.#details.wins, step);
  }

  /** How many safes everybody has opened up to this step. */
  readScore(step: number): Pair<number> {
    return countWins(this.#details.wins.filter((win) => win.step < step));
  }

  #catchOf(position: number): number | undefined {
    return this.#details.catches[position === 0 ? 0 : 1] ?? undefined;
  }

  countOf(position: number): number {
    return this.#details.opened[position]?.count ?? 0;
  }

  /** In which step the last bolt sprang open. */
  openedAt(position: number): number | undefined {
    const lock = this.#details.opened[position];
    return lock && lock.count > 0 ? lock.at : undefined;
  }

  /** From 0 to 1. */
  trembleOf(position: number, dial: number): number {
    const catchesAt = this.#catchOf(position);
    if (catchesAt === undefined) return 0;
    return findTremble(dial, catchesAt, this.#details.wins.length);
  }

  /** Whether the bolt springs open if nobody touches the dial now. */
  hasCaughtAt(position: number, pawn: Pawn): boolean {
    const catchesAt = this.#catchOf(position);
    if (catchesAt === undefined || readSpin(pawn) !== 0) return false;
    return isCaught(readDial(pawn), catchesAt, this.#details.wins.length);
  }
}
