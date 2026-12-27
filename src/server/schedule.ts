export interface Appointment {
  readonly at: number;
  readonly run: () => void;
}

/**
 * Runs everything at exactly the time it was planned for, no matter how rarely
 * time is let in. Only so do the same inputs always lead to the same game.
 */
export class Schedule {
  /** In the order in which they were made, which also decides ties. */
  readonly #appointments = new Set<Appointment>();
  #now: number;

  constructor(now: number) {
    this.#now = now;
  }

  get now(): number {
    return this.#now;
  }

  after(delayMs: number, run: () => void): Appointment {
    const appointment = { at: this.#now + delayMs, run };
    this.#appointments.add(appointment);
    return appointment;
  }

  cancel(appointment: Appointment): void {
    this.#appointments.delete(appointment);
  }

  advance(now: number): void {
    let next = this.#findNext();
    while (next && next.at <= now) {
      this.#appointments.delete(next);
      this.#now = next.at;
      next.run();
      next = this.#findNext();
    }
    // The clock of a computer may be set back, a game never runs backwards.
    this.#now = Math.max(this.#now, now);
  }

  #findNext(): Appointment | undefined {
    let next: Appointment | undefined;
    for (const appointment of this.#appointments) {
      if (!next || appointment.at < next.at) next = appointment;
    }
    return next;
  }
}
