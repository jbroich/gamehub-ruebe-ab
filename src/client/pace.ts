import { stepMs } from "../shared/movement.ts";

/** How much faster or slower time may run without anybody noticing. */
const largestChange = 0.1;
/** With a larger difference than half a second, catching up takes too long. */
const largestDrift = 15;
/** About five seconds, because the server sends a snapshot after every step. */
const rememberedDelays = 150;
/** Being prepared for the very slowest messages would cost more than it helps. */
const ignoredShare = 0.05;

/** Counts steps evenly, although its goal changes all the time. */
export class Pace {
  #step = -Infinity;
  #now = 0;

  /** The current step, plus how much of the next one is already over. */
  get step(): number {
    return this.#step;
  }

  /** Never goes back, and never beyond the limit. */
  advance(now: number, goal: number, limit = Infinity): void {
    const elapsed = Math.max(0, now - this.#now) / stepMs;
    this.#now = now;
    const drift = goal - (this.#step + elapsed);
    // Far too early, so time stands still for a while.
    if (drift < -largestDrift) return;
    const change = elapsed * largestChange;
    const next =
      drift > largestDrift
        ? goal
        : this.#step + elapsed + Math.min(change, Math.max(-change, drift));
    this.jumpTo(Math.min(next, limit));
  }

  jumpTo(step: number): void {
    this.#step = Math.max(this.#step, step);
  }
}

/** Remembers how late messages were, to be prepared for the next ones. */
export class Delays {
  readonly #latest: number[] = [];
  #longest: number | undefined;

  /** The longest delay to expect, unknown before the first message. */
  get longest(): number | undefined {
    return this.#longest;
  }

  add(delay: number): void {
    this.#latest.push(delay);
    if (this.#latest.length > rememberedDelays) this.#latest.shift();
    const longestFirst = this.#latest.toSorted((a, b) => b - a);
    this.#longest =
      longestFirst[Math.floor(longestFirst.length * ignoredShare)];
  }
}
