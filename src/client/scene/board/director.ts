import {
  type BoardEvent,
  type BoardView,
  isShowEvent,
  pauseMs,
  stretchOf,
  type Tempo,
  type TurnView,
  watchMsOf,
} from "../../../shared/board.ts";

/** One event while the audience watches it, in milliseconds of the show. */
export interface Cue<Event extends BoardEvent = BoardEvent> {
  readonly event: Event;
  readonly startsAt: number;
  /** Until then something is to be seen. The next cue may start earlier. */
  readonly endsAt: number;
  /** From then on, the next thing may happen. */
  readonly freeAt: number;
  /** Whatever moves has arrived by then, and stays for everybody to see. */
  readonly arrivesAt: number;
  /** How much longer than usual everything takes that belongs to it. */
  readonly stretch: number;
  /** On the clock of the page */
  readonly receivedAt: number;
}

/** The turn, without what the others are waiting for. */
export type ShownTurn = Omit<TurnView, "deciding">;

/**
 * For whatever is to be seen longer than anybody has to watch it, because the
 * next thing may already begin meanwhile.
 */
const longerMs: Partial<Record<BoardEvent["type"], number>> = {
  // The name is still there when the dice fall.
  TURN_STARTED: 1300,
  // Whoever has rolled may show what they think of it, unless it goes on.
  ROLLED: 2900,
  // The die that nobody wants is still on its way.
  PICKED: 720,
  // What somebody chose stays to be seen while it goes on.
  DECIDED: 900,
  CASH_FOUND: 1300,
  TURF_CLAIMED: 1700,
  TURF_EXTENDED: 1500,
  DUEL_DRAWN: 1600,
  STEW_LEFTOVERS: 1300,
  PAID_OUT: 2600,
  ITEM_BOUGHT: 1900,
  THIRD_DIE_USED: 1500,
  LOADED_DIE_USED: 1500,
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
class Picture {
  readonly pads: number[];
  /** Who owns which turf, by the number of the pad. */
  readonly owners: Map<number, number>;
  /** Every turf with a watchtower, by the number of the pad. */
  readonly towers: Set<number>;
  /** The last round of every padlock, by the number of the pad. */
  readonly locks: Map<number, number>;
  /** Figures that are glued to their pad */
  readonly stuck: Set<number>;
  /** Pads with soap on them */
  readonly soaps: Set<number>;
  turn: ShownTurn | undefined;

  constructor({ figures, turfs, turn, soaps }: BoardView) {
    this.pads = figures.map(({ pad }) => pad);
    this.owners = new Map(turfs.map(({ pad, owner }) => [pad, owner]));
    this.towers = new Set(
      turfs.filter(({ isExtended }) => isExtended).map(({ pad }) => pad),
    );
    this.locks = new Map(
      turfs.flatMap(({ pad, lockedUntil }) =>
        lockedUntil === undefined ? [] : [[pad, lockedUntil] as const],
      ),
    );
    this.stuck = new Set(
      [...figures.keys()].filter((figure) => figures[figure]?.isStuck),
    );
    this.soaps = new Set(soaps);
    this.turn = turn;
  }

  apply(event: BoardEvent): void {
    switch (event.type) {
      case "ROUND_STARTED":
        for (const [pad, until] of this.locks) {
          if (until < event.round) this.locks.delete(pad);
        }
        return;
      case "TURF_LOCKED":
        this.locks.set(event.pad, event.until);
        return;
      case "GLUE_SPILLED":
        this.stuck.add(event.other);
        return;
      case "GLUE_FELT":
        this.stuck.delete(event.figure);
        this.#changeTurn({ stepsLeft: 1, isWithoutDice: true });
        return;
      case "SOAP_LAID":
        this.soaps.add(event.pad);
        return;
      case "SOAP_SLIPPED":
        this.soaps.delete(event.pad);
        this.#changeTurn({ stepsLeft: 0 });
        return;
      case "TURFS_TRADED":
        this.owners.set(event.taken, event.figure);
        this.owners.set(event.given, event.other);
        return;
      case "TURN_STARTED":
        this.turn = { figure: event.figure, stepsLeft: 0 };
        return;
      case "ROLLED":
        this.#changeTurn({ dice: event.dice });
        return;
      case "PICKED":
        this.#changeTurn({ picked: event.die, stepsLeft: event.die });
        return;
      case "STEPPED":
        this.pads[event.figure] = event.to;
        this.#changeTurn({ stepsLeft: (this.turn?.stepsLeft ?? 1) - 1 });
        return;
      case "TRAPPED":
        this.pads[event.figure] = event.to;
        return;
      case "CART_RIDDEN":
        this.pads[event.figure] = event.to;
        this.#changeTurn({ isWithoutDice: true });
        return;
      case "SWAPPED":
        this.pads[event.figure] = event.to;
        this.pads[event.other] = event.from;
        return;
      case "TURF_DEALT":
      case "TURF_CLAIMED":
      case "TURF_TAKEN_OVER":
        this.owners.set(event.pad, event.figure);
        this.locks.delete(event.pad);
        return;
      case "TURF_EXTENDED":
        this.towers.add(event.pad);
        return;
      case "MINIGAME_STARTED":
        this.turn = undefined;
        return;
    }
  }

  #changeTurn(changes: Partial<ShownTurn>): void {
    if (this.turn) this.turn = { ...this.turn, ...changes };
  }

  isSameAs(other: Picture): boolean {
    return (
      this.pads.every((pad, figure) => pad === other.pads[figure]) &&
      isSameMap(this.owners, other.owners) &&
      isSameMap(this.locks, other.locks) &&
      isSameSet(this.towers, other.towers) &&
      isSameSet(this.stuck, other.stuck) &&
      isSameSet(this.soaps, other.soaps) &&
      isSameTurn(this.turn, other.turn)
    );
  }
}

function isSameMap(
  one: ReadonlyMap<number, number>,
  other: ReadonlyMap<number, number>,
): boolean {
  return (
    one.size === other.size &&
    [...one].every(([key, value]) => other.get(key) === value)
  );
}

function isSameSet(
  one: ReadonlySet<number>,
  other: ReadonlySet<number>,
): boolean {
  return one.size === other.size && [...one].every((value) => other.has(value));
}

function isSameTurn(
  one: ShownTurn | undefined,
  other: ShownTurn | undefined,
): boolean {
  return (
    one?.figure === other?.figure &&
    one?.picked === other?.picked &&
    one?.stepsLeft === other?.stepsLeft &&
    one?.isWithoutDice === other?.isWithoutDice &&
    one?.dice?.join() === other?.dice?.join()
  );
}

/**
 * Turns the events of the board into a show, one after the other, just as they
 * happened. Everybody watches the same thing.
 *
 * The board is always right. Whoever comes late, misses something or falls
 * behind too far sees it as it is, without what led there.
 */
export class Director {
  /** How the audience sees the board. A cue counts as soon as it starts. */
  #shown: Picture;
  /** How it will look once every cue has started. */
  #expected: Picture;
  /** In the order in which they start */
  #waiting: Cue[] = [];
  #running: Cue[] = [];
  /** The last one that was planned */
  #latest: Cue | undefined;
  /** From when on something new may happen, in the time of the show. */
  #freeAt = 0;
  #time = 0;
  #clock: number;
  #tempo: Tempo;

  constructor(board: BoardView, now: number) {
    this.#shown = new Picture(board);
    this.#expected = new Picture(board);
    this.#clock = now;
    this.#tempo = board.tempo;
  }

  /** Where the figures stand, or where they are on their way to. */
  get pads(): readonly number[] {
    return this.#shown.pads;
  }

  get owners(): ReadonlyMap<number, number> {
    return this.#shown.owners;
  }

  /** Every turf with a watchtower. */
  get towers(): ReadonlySet<number> {
    return this.#shown.towers;
  }

  /** Every locked turf, and the last round of its padlock. */
  get locks(): ReadonlyMap<number, number> {
    return this.#shown.locks;
  }

  /** Everybody who is glued to their pad. */
  get stuck(): ReadonlySet<number> {
    return this.#shown.stuck;
  }

  /** Every pad on which somebody would slip. */
  get soaps(): ReadonlySet<number> {
    return this.#shown.soaps;
  }

  /** Whose turn the audience sees, which may already be over on the server. */
  get turn(): ShownTurn | undefined {
    return this.#shown.turn;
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
  progressOf({ startsAt, arrivesAt }: Cue): number {
    return clamp((this.#time - startsAt) / (arrivesAt - startsAt), 0, 1);
  }

  /**
   * How long the cue has been running, in milliseconds as if the tempo was
   * brisk. Whatever belongs to it can count on the usual times.
   */
  ageOf({ startsAt, stretch }: Cue): number {
    return (this.#time - startsAt) / stretch;
  }

  /** How long the cue is still to be seen, in milliseconds. */
  timeLeftOf({ endsAt }: Cue): number {
    return endsAt - this.#time;
  }

  /** Whether nothing else happens yet. */
  isHeld({ freeAt }: Cue): boolean {
    return this.#time < freeAt;
  }

  /** How long it takes on the clock until everybody has seen everything. */
  timeUntilFree(now: number): number {
    this.advance(now);
    return Math.max(0, this.#freeAt - this.#time) / this.#speed;
  }

  /**
   * Plans the events.
   * @param board What the server says now. Already contains the outcome.
   */
  receive(board: BoardView, events: readonly BoardEvent[], now: number): void {
    this.advance(now);
    this.#tempo = board.tempo;
    for (const event of events) {
      // Everybody may ask for the next step, and then nobody wants to wait for
      // the rest of this one.
      if (isShowEvent(event)) this.#skipToEnd();
      this.#expected.apply(event);
      this.#plan(event, now);
    }
    // After a lost connection, the events in between are missing.
    if (!this.#expected.isSameAs(new Picture(board))) this.#settle(board);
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
    const latest = this.#latest;
    // Everybody gets paid at the same moment.
    const isTogether =
      event.type === "PAID_OUT" && latest?.event.type === event.type;
    const startsAt = isTogether
      ? latest.startsAt
      : Math.max(this.#time, this.#freeAt);
    const holdsMs = watchMsOf(event, this.#tempo);
    const pause = pauseMs[event.type] ?? 0;
    const stretch = stretchOf(event, this.#tempo);
    // Time to read is no reason to move any slower.
    const movesMs = (longerMs[event.type] ?? watchMsOf(event)) * stretch;
    const arrivesAt = startsAt + movesMs;
    const endsAt = startsAt + Math.max(movesMs, holdsMs) + pause;
    const cue: Cue = {
      event,
      startsAt,
      arrivesAt,
      endsAt,
      freeAt: startsAt + holdsMs,
      stretch,
      receivedAt: now,
    };
    this.#freeAt = cue.freeAt;
    this.#waiting.push(cue);
    this.#latest = cue;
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
    this.#shown = new Picture(board);
    this.#expected = new Picture(board);
    this.#clearCues();
  }

  #clearCues(): void {
    this.#waiting = [];
    this.#running = [];
    this.#freeAt = this.#time;
  }
}
