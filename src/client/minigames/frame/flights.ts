import type { ScoreChange } from "./scores.ts";

/** So long, a number stands above the figure, in milliseconds. */
const holdMs = { own: 640, other: 480 } as const;
/** Then it flies into the card, or falls and is gone. */
const travelMs = 340;
const popMs = 110;

/** A number on its way from a figure to its card. */
export interface Flight {
  /** Never the same for two of them. */
  readonly id: number;
  readonly side: number;
  /** Whose head it starts from. */
  readonly position: number;
  readonly isGain: boolean;
  readonly isOwn: boolean;
  /** Everything that came together while it was still standing there. */
  difference: number;
  /** When it appeared, and when something was added to it for the last time. */
  readonly startedAt: number;
  changedAt: number;
}

/** Where a number is right now, and how it looks. */
export interface FlightPose {
  /** From 0, above the figure, to 1, in the card. */
  readonly way: number;
  /** How far it has risen above the figure, or fallen below, in its own size. */
  readonly rise: number;
  readonly scale: number;
  /** In degrees. */
  readonly turn: number;
  readonly opacity: number;
}

/**
 * All numbers in the air. If somebody gets something several times in a row, it
 * adds up in a single number, because six people with three numbers each would be
 * a cloud and no answer.
 */
export class Flights {
  readonly #flights: Flight[] = [];
  #nextId = 0;

  get all(): readonly Flight[] {
    return this.#flights;
  }

  add(
    { side, difference, isGain }: ScoreChange,
    { position, isOwn }: { position: number; isOwn: boolean },
    now: number,
  ): void {
    const waiting = this.#flights.find(
      (flight) =>
        flight.side === side &&
        flight.isGain === isGain &&
        now - flight.startedAt < holdOf(flight),
    );
    if (waiting) {
      waiting.difference += difference;
      waiting.changedAt = now;
      return;
    }
    this.#flights.push({
      id: this.#nextId++,
      side,
      position,
      isGain,
      isOwn,
      difference,
      startedAt: now,
      changedAt: now,
    });
  }

  /** Whether the card of a side still waits for something. */
  isAwaited(side: number): boolean {
    return this.#flights.some((flight) => flight.side === side);
  }

  /** @returns those that have just arrived. */
  advance(now: number): Flight[] {
    const landed = this.#flights.filter(
      (flight) => now - flight.startedAt >= holdOf(flight) + travelMs,
    );
    for (const flight of landed) {
      this.#flights.splice(this.#flights.indexOf(flight), 1);
    }
    return landed;
  }
}

function holdOf({ isOwn }: Flight): number {
  return isOwn ? holdMs.own : holdMs.other;
}

/** The same age always looks the same, so pictures of it can be compared. */
export function poseFlight(flight: Flight, now: number): FlightPose {
  const age = Math.max(0, now - flight.startedAt);
  const hold = holdOf(flight);
  const travel = Math.min(1, Math.max(0, (age - hold) / travelMs));
  // Every time something is added, the number jumps once more.
  const pop = Math.min(1, Math.max(0, (now - flight.changedAt) / popMs));
  const isNew = flight.changedAt === flight.startedAt;
  const bounce = Math.sin(Math.PI * pop) * 0.45;
  const size = (isNew ? pop : 1) + bounce;
  const rise = 0.7 * Math.sqrt(Math.min(1, age / hold));
  if (!flight.isGain) {
    // It drops like something that nobody wants to have dropped.
    return {
      way: 0,
      rise: 0.35 * rise - 3.4 * travel ** 2,
      scale: size * (1 - 0.35 * travel),
      turn: 6 + 38 * travel,
      opacity: 1 - travel ** 3,
    };
  }
  return {
    // Hesitates for a moment, then shoots off.
    way: travel ** 2,
    rise: rise * (1 - travel),
    scale: size * (1 - 0.45 * travel ** 2),
    turn: -5 + 5 * travel,
    opacity: 1,
  };
}
