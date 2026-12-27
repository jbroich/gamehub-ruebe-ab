import {
  rules,
  type BoardEvent,
  type BoardView,
} from "../../../shared/board.ts";

/** One event while the audience watches it, in milliseconds of the show. */
export interface Cue<Event extends BoardEvent = BoardEvent> {
  readonly event: Event;
  readonly startsAt: number;
  /** Until then something is to be seen. The next cue may start earlier. */
  readonly endsAt: number;
  /** On the clock of the page */
  readonly receivedAt: number;
}

type EventType = BoardEvent["type"];

interface Timing {
  /** How long everybody who takes part is busy. */
  readonly holds: number;
  /** How long it is to be seen. */
  readonly lasts: number;
  /** Everything before it has to be over, and nothing else happens meanwhile. */
  readonly needsAll: boolean;
}

const { stepMs, pauseMs } = rules;

/**
 * Fits the pauses of the server: whatever holds longer than those has to be
 * worth it, because the rest then hurries up.
 */
const timings: Record<EventType, Timing> = {
  ROUND_STARTED: { holds: 0, lasts: 0, needsAll: false },
  // The dice are still there for a moment when the figures leave them behind.
  ROLLED: { holds: pauseMs, lasts: pauseMs + 2 * stepMs, needsAll: false },
  STEPPED: { holds: stepMs, lasts: stepMs, needsAll: false },
  TOLL_PAID: { holds: 0, lasts: 1300, needsAll: false },
  CASH_FOUND: { holds: pauseMs, lasts: 1300, needsAll: true },
  TURF_CLAIMED: { holds: pauseMs, lasts: 1700, needsAll: true },
  TURF_TAKEN_OVER: { holds: pauseMs, lasts: 1900, needsAll: true },
  SWAPPED: { holds: 1100, lasts: 1100, needsAll: true },
  TRAPPED: { holds: 2200, lasts: 2200, needsAll: true },
  DUEL_STARTED: { holds: 1800, lasts: 1800, needsAll: true },
  DUEL_WON: { holds: pauseMs, lasts: 2400, needsAll: true },
  DUEL_DRAWN: { holds: pauseMs, lasts: 1600, needsAll: true },
  MINIGAME_STARTED: { holds: 900, lasts: 900, needsAll: true },
  PAID_OUT: { holds: 0, lasts: 2600, needsAll: false },
  FINISHED: { holds: 0, lasts: 0, needsAll: false },
};

/** Messages do not arrive evenly, and that is no reason to hurry. */
const patienceMs = 200;
/** With this delay on top, everything runs twice as fast. */
const doubleSpeedDelayMs = 1200;
const highestSpeed = 4;
/** Whoever is that late does not watch the past, but goes on in the present. */
const longestDelayMs = 4000;

function clamp(value: number, least: number, most: number): number {
  return Math.min(most, Math.max(least, value));
}

/** Everything the audience has to know about the board besides the cues. */
class Positions {
  readonly pads: number[];
  readonly stepsLeft: number[];
  /** Who owns which turf, by the number of the pad. */
  readonly owners: Map<number, number>;

  constructor({ figures, turfs }: BoardView) {
    this.pads = figures.map(({ pad }) => pad);
    this.stepsLeft = figures.map(({ stepsLeft }) => stepsLeft);
    this.owners = new Map(turfs.map(({ pad, owner }) => [pad, owner]));
  }

  apply(event: BoardEvent): void {
    switch (event.type) {
      case "ROLLED":
        this.stepsLeft[event.figure] = event.picked;
        return;
      case "STEPPED":
        this.pads[event.figure] = event.to;
        this.stepsLeft[event.figure] = (this.stepsLeft[event.figure] ?? 1) - 1;
        return;
      case "TRAPPED":
        this.pads[event.figure] = event.to;
        return;
      case "SWAPPED":
        this.pads[event.figure] = event.to;
        this.pads[event.other] = event.from;
        return;
      case "TURF_CLAIMED":
      case "TURF_TAKEN_OVER":
        this.owners.set(event.pad, event.figure);
        return;
    }
  }

  isSameAs(other: Positions): boolean {
    return (
      this.pads.every((pad, figure) => pad === other.pads[figure]) &&
      this.stepsLeft.every((steps, at) => steps === other.stepsLeft[at]) &&
      this.owners.size === other.owners.size &&
      [...this.owners].every(([pad, owner]) => other.owners.get(pad) === owner)
    );
  }
}

/**
 * Turns the events of the board into a show: whatever belongs to one figure
 * happens one after the other, all figures walk at the same time, and what
 * everybody has to see gets the stage for itself.
 *
 * The board is always right. Whoever comes late, misses something or falls
 * behind too far sees it as it is, without what led there.
 */
export class Director {
  /** How the audience sees the board. A cue counts as soon as it starts. */
  #shown: Positions;
  /** How it will look once every cue has started. */
  #expected: Positions;
  #waiting: Cue[] = [];
  #running: Cue[] = [];
  /** From when on a figure may do something new, in the time of the show. */
  #freeAt: number[];
  #time = 0;
  #clock: number;

  constructor(board: BoardView, now: number) {
    this.#shown = new Positions(board);
    this.#expected = new Positions(board);
    this.#freeAt = board.figures.map(() => 0);
    this.#clock = now;
  }

  /** Where the figures stand, or where they are on their way to. */
  get pads(): readonly number[] {
    return this.#shown.pads;
  }

  get stepsLeft(): readonly number[] {
    return this.#shown.stepsLeft;
  }

  get owners(): ReadonlyMap<number, number> {
    return this.#shown.owners;
  }

  /** What is to be seen right now, in the order in which it started. */
  get running(): readonly Cue[] {
    return this.#running;
  }

  /** Whether the audience sees the board as it is. */
  get isAtRest(): boolean {
    return this.#waiting.length === 0 && this.#running.length === 0;
  }

  /** How much of the cue is over, from 0 to 1. */
  progressOf({ startsAt, endsAt }: Cue): number {
    return clamp((this.#time - startsAt) / (endsAt - startsAt), 0, 1);
  }

  /** How long the cue has been running, in milliseconds of the show. */
  ageOf({ startsAt }: Cue): number {
    return this.#time - startsAt;
  }

  /** How long it takes on the clock until nobody is busy anymore. */
  timeUntilFree(now: number): number {
    this.advance(now);
    const freeAt = Math.max(...this.#freeAt);
    return Math.max(0, freeAt - this.#time) / this.#speed;
  }

  /**
   * Plans the events.
   * @param board What the server says now. Already contains the outcome.
   */
  receive(board: BoardView, events: readonly BoardEvent[], now: number): void {
    this.advance(now);
    for (const event of events) {
      this.#expected.apply(event);
      this.#plan(event, now);
    }
    // After a lost connection, the events in between are missing.
    if (!this.#expected.isSameAs(new Positions(board))) this.#settle(board);
    this.#startDue();
  }

  /** Lets time pass. After a long break, everything in between is over. */
  advance(now: number): void {
    const elapsed = Math.max(0, now - this.#clock);
    this.#clock = Math.max(this.#clock, now);
    if (this.#delay > longestDelayMs) {
      this.#skipToEnd();
    } else {
      this.#time += elapsed * this.#speed;
    }
    this.#startDue();
  }

  /** How long the first of all waiting cues has been waiting on the clock. */
  get #delay(): number {
    const [next] = this.#waiting;
    return next ? this.#clock - next.receivedAt : 0;
  }

  /** Runs faster the longer something has to wait. */
  get #speed(): number {
    const delay = Math.max(0, this.#delay - patienceMs);
    return Math.min(highestSpeed, 1 + delay / doubleSpeedDelayMs);
  }

  #plan(event: BoardEvent, now: number): void {
    const { holds, lasts, needsAll } = timings[event.type];
    const own = needsAll ? undefined : mainFigureOf(event);
    const freeAt =
      own === undefined ? Math.max(...this.#freeAt) : (this.#freeAt[own] ?? 0);
    const startsAt = Math.max(this.#time, freeAt);
    const cue = { event, startsAt, endsAt: startsAt + lasts, receivedAt: now };
    if (own !== undefined) this.#freeAt[own] = startsAt + holds;
    else if (needsAll) this.#freeAt.fill(startsAt + holds);
    // Figures may be done at different times, so this is not always the end.
    const position = this.#waiting.findIndex(
      (other) => other.startsAt > startsAt,
    );
    this.#waiting.splice(position < 0 ? Infinity : position, 0, cue);
  }

  #startDue(): void {
    while (this.#waiting[0] && this.#waiting[0].startsAt <= this.#time) {
      const cue = this.#waiting.shift();
      if (!cue) break;
      this.#shown.apply(cue.event);
      this.#running.push(cue);
    }
    if (this.#running.some(({ endsAt }) => endsAt <= this.#time)) {
      this.#running = this.#running.filter(({ endsAt }) => endsAt > this.#time);
    }
  }

  #skipToEnd(): void {
    for (const { event } of this.#waiting) this.#shown.apply(event);
    this.#clearCues();
  }

  #settle(board: BoardView): void {
    this.#shown = new Positions(board);
    this.#expected = new Positions(board);
    this.#clearCues();
  }

  #clearCues(): void {
    this.#waiting = [];
    this.#running = [];
    this.#freeAt.fill(this.#time);
  }
}

/** Whom it is about, or nobody if it is about the whole board. */
export function mainFigureOf(event: BoardEvent): number | undefined {
  switch (event.type) {
    case "ROUND_STARTED":
    case "MINIGAME_STARTED":
    case "FINISHED":
      return undefined;
    case "DUEL_STARTED":
    case "DUEL_DRAWN":
      return event.challenger;
    case "DUEL_WON":
      return event.winner;
    default:
      return event.figure;
  }
}
