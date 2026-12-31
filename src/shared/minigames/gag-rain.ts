// In some minigames, gags fall from the sky, see `gags.ts`. This is about where
// and when they do, and who picks them up. It works around a game, whose own
// rules know nothing about it.

import { type GagKind, gagKinds, pickUpGag } from "../gags.ts";
import {
  hasFallen,
  type MovePawns,
  type Pawn,
  round,
  stepsPerSecond,
} from "../movement.ts";
import { createRandom, drawInteger, type Random } from "../random.ts";
import { findDistance, type Place } from "./circle.ts";
import type { MinigameRules } from "./rules.ts";

/** Every number of the rain. Lengths are in meters. */
export const gagRain = {
  /** Until then, everybody gets to know the game itself. */
  firstStep: 4 * stepsPerSecond,
  /** Between two of them if four play, at least and at most. */
  shortestPause: 3 * stepsPerSecond,
  longestPause: 5 * stepsPerSecond,
  /** So long, a shadow says where the next one comes down. */
  fallSteps: 1.2 * stepsPerSecond,
  /** If nobody wants it, it makes room for another one. */
  staySteps: 9 * stepsPerSecond,
  /** For so long, pages still get to know who has taken it. */
  memorySteps: stepsPerSecond,
  /** Between the middle of a pawn and that of a gag. */
  reach: 0.85,
  /** Whoever is higher up jumps over it. */
  reachUp: 0.7,
  /** Not right at the wall, or only one would get there. */
  wallGap: 0.8,
  /** Nobody has an advantage from more than that. */
  fairDistance: 3,
} as const;

/** Where something can come down. The middle of it is the one of the plane. */
export interface GagField {
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly isRound?: true;
  /** Whether something else is in the way there. */
  isBlocked?(place: Place): boolean;
}

export interface GagDrop extends Place {
  readonly id: number;
  readonly kind: GagKind;
  readonly landsAt: number;
  /** Nobody has wanted it until then. */
  readonly leavesAt: number;
  readonly takenAt?: number;
}

/** What the details of a game have on top of their own, if it rains in there. */
export interface GagDetails {
  readonly gags?: readonly GagDrop[];
}

/** Not for the first ones, which come before anybody has seen anything. */
export function readGags(details: unknown): readonly GagDrop[] {
  return (details as GagDetails | undefined)?.gags ?? [];
}

/** Whether somebody could pick it up in this step. */
export function isLying(drop: GagDrop, step: number): boolean {
  const { takenAt, landsAt, leavesAt } = drop;
  return takenAt === undefined && step >= landsAt && step < leavesAt;
}

/** Runs on both sides. Whoever is closest gets what lies there. */
export function pickUpGags(
  pawns: Pawn[],
  drops: readonly GagDrop[],
  step: number,
): Pawn[] {
  const { reach, reachUp } = gagRain;
  let result = pawns;
  for (const { id, kind, x, z } of drops.filter((one) => isLying(one, step))) {
    // The page that has seen it first does not know yet what the server says.
    if (result.some(({ gag }) => gag?.id === id)) continue;
    const [closest] = result
      .map((pawn, position) => ({
        pawn,
        position,
        distance: findDistance(pawn, { x, z }),
      }))
      .filter(
        ({ pawn, distance }) =>
          distance <= reach &&
          pawn.y <= reachUp &&
          !hasFallen(pawn) &&
          pawn.staggerSteps === 0 &&
          !pawn.gag,
      )
      .toSorted((one, other) => one.distance - other.distance);
    if (!closest) continue;
    const gag = pickUpGag(id, kind);
    result = result.with(closest.position, { ...closest.pawn, gag });
  }
  return result;
}

/** Moves everybody as the game does, and lets them pick up what lies there. */
export function moveInRain(
  move: MovePawns,
  readDrops: () => readonly GagDrop[],
): MovePawns {
  return (pawns, inputs, step) =>
    pickUpGags(move(pawns, inputs, step), readDrops(), step);
}

/** Decides what falls down where. Only the server has one. */
export class GagRain {
  drops: readonly GagDrop[] = [];
  readonly #field: GagField;
  /** Whatever the game draws first does not depend on the rain. */
  readonly #seeds: Random;
  #random: Random | undefined;
  readonly #figureCount: number;
  #bag: readonly GagKind[] = [];
  #nextId = 0;
  #nextAt: number = gagRain.firstStep;

  constructor(field: GagField, figureCount: number, random: Random) {
    this.#field = field;
    this.#figureCount = figureCount;
    this.#seeds = random;
  }

  /** Has to be called in every step, before anybody moves. */
  fall(pawns: readonly Pawn[], step: number): void {
    const { memorySteps } = gagRain;
    const known = this.drops.filter(
      ({ leavesAt, takenAt = Infinity }) =>
        step < Math.min(leavesAt, takenAt + memorySteps),
    );
    // Pages get it again whenever it is another list.
    if (known.length < this.drops.length) this.drops = known;
    if (step < this.#nextAt) return;
    this.#random ??= createRandom(drawInteger(this.#seeds, 0, 2 ** 31 - 1));
    const random = this.#random;
    this.#nextAt = step + this.#drawPause(random);
    const lying = this.drops.filter(({ takenAt }) => takenAt === undefined);
    if (lying.length >= (this.#figureCount > 4 ? 3 : 2)) return;
    const place = this.#drawPlace(random, pawns, lying);
    if (!place) return;
    const landsAt = step + gagRain.fallSteps;
    const leavesAt = landsAt + gagRain.staySteps;
    const id = this.#nextId++;
    const drop = {
      id,
      kind: this.#drawKind(random),
      ...place,
      landsAt,
      leavesAt,
    };
    this.drops = [...this.drops, drop];
  }

  /** Remembers what somebody has taken. Right after everybody has moved. */
  settle(pawns: readonly Pawn[], step: number): void {
    const taken = this.drops.filter(
      ({ id, takenAt }) =>
        takenAt === undefined && pawns.some(({ gag }) => gag?.id === id),
    );
    if (taken.length === 0) return;
    this.drops = this.drops.map((drop) =>
      taken.includes(drop) ? { ...drop, takenAt: step } : drop,
    );
  }

  /** The more there are, the more of them want to have fun. */
  #drawPause(random: Random): number {
    const { shortestPause, longestPause } = gagRain;
    const pause = drawInteger(random, shortestPause, longestPause);
    return Math.round((pause * 5) / (this.#figureCount + 1));
  }

  /** Everything comes once before something comes again. */
  #drawKind(random: Random): GagKind {
    if (this.#bag.length === 0) this.#bag = gagKinds;
    const index = drawInteger(random, 0, this.#bag.length - 1);
    const kind = this.#bag[index] ?? "GLOVE";
    this.#bag = this.#bag.filter((one) => one !== kind);
    return kind;
  }

  /** Far enough from everybody, so that it is a race. */
  #drawPlace(
    random: Random,
    pawns: readonly Pawn[],
    lying: readonly GagDrop[],
  ): Place | undefined {
    const { wallGap, fairDistance } = gagRain;
    const { halfWidth, halfDepth, isRound, isBlocked } = this.#field;
    const draw = (half: number) => round((2 * random() - 1) * (half - wallGap));
    const others = [...pawns.filter((pawn) => !hasFallen(pawn)), ...lying];
    const rate = (place: Place) =>
      Math.min(
        fairDistance,
        ...others.map((other) => findDistance(other, place)),
      );
    const [best] = Array.from({ length: 12 }, () => ({
      x: draw(halfWidth),
      z: draw(halfDepth),
    }))
      .filter(
        (place) =>
          !isBlocked?.(place) &&
          (!isRound ||
            findDistance(place, { x: 0, z: 0 }) <= halfWidth - wallGap),
      )
      .toSorted((one, other) => rate(other) - rate(one));
    return best;
  }
}

/** The rules of a game in which it also rains. */
export function addGagRain(rules: MinigameRules, rain: GagRain): MinigameRules {
  let game: unknown;
  let drops: unknown;
  let details: unknown;
  return {
    pawns: rules.pawns,
    get details() {
      // Whoever compares both sees at once that nothing is new.
      if (!details || game !== rules.details || drops !== rain.drops) {
        game = rules.details;
        drops = rain.drops;
        details = { ...(rules.details as object), gags: rain.drops };
      }
      return details;
    },
    ...(rules.privateDetailsFor && {
      privateDetailsFor: (position: number) =>
        rules.privateDetailsFor?.(position),
    }),
    step(pawns, inputs, step) {
      if (!rules.isOver) rain.fall(pawns, step);
      const moved = rules.step(pawns, inputs, step);
      const result = pickUpGags(moved, rain.drops, step);
      rain.settle(result, step);
      return result;
    },
    get isOver() {
      return rules.isOver;
    },
    rank: () => rules.rank(),
  };
}
