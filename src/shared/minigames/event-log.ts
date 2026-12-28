/** Something that happened in a step and changes everything after it. */
export interface GameEvent {
  readonly step: number;
}

/**
 * In steps. After that, the server must have heard of it, unless it never will. A
 * key that arrives too late counts for a later step than the page has guessed.
 */
export const longestDoubt = 45;

/**
 * What the players did, such as pushes and shots. The server knows all of it at
 * once. A page only knows what the server has said so far, and what its own
 * figure has just done. That is a guess until the server says the same.
 */
export class EventLog<Event extends GameEvent> {
  readonly #isSame: (guess: Event, known: Event) => boolean;
  readonly #onChange: (step: number) => void;
  #known: readonly Event[] = [];
  #guesses: readonly Event[] = [];

  constructor(options: {
    /** Whether the server means what the page has guessed. */
    isSame: (guess: Event, known: Event) => boolean;
    /** Is called with the first step that may be different from now on. */
    onChange: (step: number) => void;
  }) {
    this.#isSame = options.isSame;
    this.#onChange = options.onChange;
  }

  /** Only what is certain. */
  get known(): readonly Event[] {
    return this.#known;
  }

  /** Also what is only a guess. */
  get all(): readonly Event[] {
    if (this.#guesses.length === 0) return this.#known;
    return [...this.#known, ...this.#guesses];
  }

  /** Takes over what the server says, which only ever gets longer. */
  learn(known: readonly Event[]): void {
    const fresh = known.slice(this.#known.length);
    if (fresh.length === 0) return;
    this.#known = known;
    // Every step up to here is history, and history has no guesses.
    const certain = Math.max(...fresh.map(({ step }) => step));
    this.#dropGuesses(
      (guess) =>
        guess.step <= certain ||
        fresh.some((event) => this.#isSame(guess, event)),
    );
    for (const { step } of fresh) this.#onChange(step);
  }

  /** Something the server will most likely say, too. */
  guess(event: Event): void {
    if (this.#known.some((known) => this.#isSame(event, known))) return;
    this.#guesses = [...this.#guesses, event];
    this.#onChange(event.step);
  }

  /**
   * Has to be called before a step is played. After news from the server, a page
   * plays the same steps once more, and may guess something else this time.
   */
  forget(step: number): void {
    this.#dropGuesses(
      (guess) => guess.step >= step || guess.step < step - longestDoubt,
    );
  }

  #dropGuesses(isOutdated: (guess: Event) => boolean): void {
    const outdated = this.#guesses.filter(isOutdated);
    if (outdated.length === 0) return;
    this.#guesses = this.#guesses.filter((guess) => !outdated.includes(guess));
    for (const { step } of outdated) this.#onChange(step);
  }

  /** Only for the server, for which nothing is a guess. */
  confirm(): void {
    if (this.#guesses.length === 0) return;
    this.#known = [...this.#known, ...this.#guesses];
    this.#guesses = [];
  }
}
