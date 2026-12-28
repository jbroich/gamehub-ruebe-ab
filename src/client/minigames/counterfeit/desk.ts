import {
  counterfeit,
  type CounterfeitDetails,
  type CounterfeitSecrets,
  isSorting,
  type Note,
  type Sorting,
  throwNotes,
} from "../../../shared/minigames/counterfeit.ts";
import type { MovePawns, Pawn } from "../../../shared/movement.ts";

/** A note in front of the player. */
export interface LyingNote {
  readonly note: Note;
  /** From 0, the back is up, to 1, everybody can see what is on it. */
  readonly turnedShare: number;
}

/** A note on its way to where it was thrown. */
export interface FlyingNote {
  readonly note: Note;
  readonly side: 1 | -1;
  /** From 0, still in front of the player, to 1. */
  readonly share: number;
}

/** So long before it counts, a note is turned over. */
const turnSteps = 6;

/**
 * What this page knows about the notes. It gets the next one a bit too early, so
 * that nobody has to wait for the network, and shows it when its time has come.
 */
export class Desk {
  #details: CounterfeitDetails;
  /** The position of this player, or -1 for whoever only watches. */
  readonly own: number;
  #note: Note | undefined;
  #before: Note | undefined;

  constructor(details: CounterfeitDetails, secrets?: CounterfeitSecrets) {
    this.#details = details;
    this.own = secrets?.position ?? -1;
    this.#note = secrets?.note;
  }

  /** Who sits where. */
  get places(): readonly number[] {
    return this.#details.places;
  }

  get counts(): readonly number[] {
    return this.#details.counts;
  }

  /** What became of the last note of somebody. */
  sortingOf(position: number): Sorting | undefined {
    return this.#details.sortings[position];
  }

  update(details: CounterfeitDetails, secrets?: CounterfeitSecrets): void {
    this.#details = details;
    const note = secrets?.note;
    if (note?.number === this.#note?.number) return;
    this.#before = this.#note ?? this.#before;
    this.#note = note;
  }

  /** The others are only shown as the server says. */
  readonly move: MovePawns = (pawns, inputs, step) =>
    throwNotes(
      pawns,
      inputs,
      (position) => position === this.own && step >= this.#shownAt,
    );

  /**
   * The own notes at one moment. A thrown one flies off at once, no matter how
   * long it takes until the server says whether that was right.
   */
  viewAt(
    step: number,
    pawn: Pawn | undefined,
  ): { lying?: LyingNote; flying?: FlyingNote } {
    const note = this.#note;
    const isNext = step < this.#shownAt;
    if (!pawn || !isSorting(pawn)) {
      return isNext ? this.#turnOver(step) : { lying: lay(note) };
    }
    const thrown = isNext ? this.#before : note;
    const { sortSteps } = counterfeit;
    const passed = sortSteps - pawn.shoveCoolDownSteps + (step % 1);
    return {
      ...(isNext && this.#turnOver(step)),
      ...(thrown && {
        flying: {
          note: thrown,
          side: pawn.facingX < 0 ? -1 : 1,
          share: Math.min(1, passed / (sortSteps - 1)),
        },
      }),
    };
  }

  /** What was wrong with the note that was thrown last, for the own player. */
  get lastNote(): Note | undefined {
    return this.#before;
  }

  get #shownAt(): number {
    return this.#note?.shownAt ?? Infinity;
  }

  #turnOver(step: number): { lying?: LyingNote } {
    const note = this.#note;
    const left = (this.#shownAt - step) / turnSteps;
    if (!note || left >= 1) return {};
    return { lying: { note, turnedShare: 1 - left } };
  }
}

function lay(note: Note | undefined): LyingNote | undefined {
  return note && { note, turnedShare: 1 };
}
