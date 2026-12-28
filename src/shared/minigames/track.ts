// What the games of the Track block have in common: something that gets faster
// and faster, things on it, and players who go out one after the other.

import { hasFallen, round, type Pawn } from "../movement.ts";

/** Crates and barrels are the same everywhere. Lengths are in meters. */
export const goods = {
  crate: { halfWidth: 0.6, halfDepth: 0.6, height: 0.85 },
  barrel: { halfWidth: 0.6, halfDepth: 0.35, height: 0.7 },
} as const;

/** How something gets faster, in meters per second and per second squared. */
export interface Ramp {
  readonly startSpeed: number;
  /** For so many seconds, it speeds up differently than afterwards. */
  readonly warmUpSeconds: number;
  readonly warmUpAcceleration: number;
  readonly acceleration: number;
}

/** How far it has moved after this time, in whole millimeters. */
export function findDistance(ramp: Ramp, seconds: number): number {
  const { startSpeed, warmUpSeconds, warmUpAcceleration, acceleration } = ramp;
  const early = Math.min(seconds, warmUpSeconds);
  const late = seconds - early;
  return round(
    startSpeed * seconds +
      warmUpAcceleration * early * (early / 2 + late) +
      (acceleration * late * late) / 2,
  );
}

/**
 * Whoever lands on a belt has to start running again. If jumping cost nothing,
 * holding the key would beat looking where the crates are.
 */
export function brakeLanding(before: Pawn | undefined, pawn: Pawn): Pawn {
  const wasFalling = (before?.velocityY ?? 0) < 0;
  // With the key held down, a pawn takes off again in the same step.
  return wasFalling && pawn.velocityY >= 0
    ? { ...pawn, velocityX: 0, velocityZ: 0 }
    : pawn;
}

/** Falling is how all games show who is out, so nobody has to send it. */
export function takeOut(pawn: Pawn): Pawn {
  return { ...pawn, y: -0.1, velocityX: 0, velocityY: 0, velocityZ: 0 };
}

/** Whether nobody is left whom the others still could beat. */
export function isDecided(pawns: readonly Pawn[]): boolean {
  return pawns.filter((pawn) => !hasFallen(pawn)).length <= 1;
}

/** Remembers who went out when, for games in which the last one wins. */
export class Survivors {
  #remaining: readonly number[];
  /** From worst to best. */
  readonly #gone: (readonly number[])[] = [];

  constructor(figureCount: number) {
    this.#remaining = Array.from({ length: figureCount }, (_, index) => index);
  }

  /** Has to be called with the pawns after every step. */
  watch(pawns: readonly Pawn[]): void {
    const isGone = (index: number) => hasFallen(pawns[index] as Pawn);
    const gone = this.#remaining.filter(isGone);
    if (gone.length > 0) this.#gone.push(gone);
    this.#remaining = this.#remaining.filter((index) => !isGone(index));
  }

  get isOver(): boolean {
    return this.#remaining.length <= 1;
  }

  /** Whoever goes out in the same step shares a group. */
  rank(): readonly (readonly number[])[] {
    return [this.#remaining, ...this.#gone.toReversed()].filter(
      ({ length }) => length > 0,
    );
  }
}
