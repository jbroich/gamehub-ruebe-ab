/**
 * Everything on a plane that follows from the steps and from what players did,
 * step by step. A page hears late what the others did, so the past may change:
 * then everything after it is calculated once more, with the same result as on
 * the server.
 */
export class Timeline<State> {
  /** By the number of the step. */
  readonly #states: State[];
  readonly #advance: (state: State, step: number) => State;

  /** @param advance Must not change the state it gets. */
  constructor(first: State, advance: (state: State, step: number) => State) {
    this.#states = [first];
    this.#advance = advance;
  }

  /** How it is once this step is over. */
  at(step: number): State {
    const wanted = Math.max(0, Math.floor(step));
    for (let next = this.#states.length; next <= wanted; next++) {
      this.#states.push(this.#advance(this.#states[next - 1] as State, next));
    }
    return this.#states[wanted] as State;
  }

  /** Something happened in this step that was not known before. */
  changeFrom(step: number): void {
    const known = Math.max(1, Math.ceil(step));
    this.#states.length = Math.min(this.#states.length, known);
  }
}
