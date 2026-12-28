// Kanalratte: everybody surfs on a manhole cover through the sewer below the
// market. Whoever hits something falls back by one row, and behind the last row
// there is only the broth. Whoever is left last wins.

import {
  bodyRadius,
  createPawn,
  hasFallen,
  idle,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawFrom, drawInteger, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { findDistance, isDecided, Survivors, takeOut } from "./track.ts";

/** Every number of the rules. Lengths are in meters, speeds in meters per second. */
export const sewer = {
  laneWidth: 1.5,
  /** Everybody needs a lane, and nobody should be lonely. */
  fewestLanes: 4,
  /** Everybody starts in the first row and has as many tries as there are rows. */
  rowCount: 3,
  rowDepth: 1.6,
  /** Fast right away, because this is a ride and not a walk. */
  startSpeed: 3,
  warmUpSeconds: 3,
  warmUpAcceleration: 2,
  acceleration: 0.16,
  /** From so far away, everything is on its way. */
  sight: 48,
  /** How high somebody is who stands or ducks, and how wide in any case. */
  standingHeight: 1.6,
  duckingHeight: 0.9,
  reach: 0.32,
  /** Whoever ducks can hardly steer. */
  duckingPace: 0.5,
  /** How fast the middle of the sharpest bend pushes everybody outwards. */
  strongestDrift: 2.2,
  shortestBend: 26,
  longestBend: 60,
  /** Whoever is hit slides back at this speed and brakes until the next row. */
  throwSpeed: 6.4,
  /** Between two obstacles, in seconds, at the beginning and at the end. */
  firstGap: 1.75,
  lastGap: 0.45,
  /**
   * After so many seconds, the last gap is reached. The more of them ride, the
   * longer somebody lasts, so it gets hectic a bit earlier for each.
   */
  hecticAfter: 70,
  hecticPerFigure: 4,
  /** The first obstacle comes after so many seconds. */
  calmSeconds: 3,
  /** Up to then, more lanes are free. */
  easySeconds: 12,
  /** After the end, the ride goes on like this, so that the winner can enjoy it. */
  victorySpeed: 6,
  runOutSteps: 20,
} as const;

/** What comes along. Everything reaches from `bottom` to `top`. */
const shapes = {
  /** Hangs across the whole canal, so everybody has to duck. */
  PIPE: { halfDepth: 0.3, bottom: 1.05, top: 2.4 },
  /** Lies across the whole canal, so everybody has to jump. */
  BEAM: { halfDepth: 0.3, bottom: 0, top: 0.5 },
  /** A fatberg fills one lane and is too high for everybody. */
  FATBERG: { halfDepth: 0.6, bottom: 0, top: 2 },
  /** Rats on a plank, who cross from one side to the other. */
  RATS: { halfDepth: 0.4, bottom: 0, top: 0.55 },
} as const;

export type ObstacleKind = keyof typeof shapes;

export interface SewerObstacle {
  /** Stays the same while the obstacle is on its way. */
  readonly id: number;
  readonly kind: ObstacleKind;
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly bottom: number;
  readonly top: number;
}

/** What pages have to know. Everything else follows from the number of the step. */
export interface SewerDetails {
  seed: number;
  /** How many figures play decides how wide the canal is. */
  figureCount: number;
  /** From this step on, the ride only rolls out. Known shortly before. */
  endsAt?: number;
}

interface Plan {
  readonly id: number;
  readonly kind: ObstacleKind;
  /** Where it is when it reaches the middle row. */
  readonly x: number;
  /** How far it swims to the side while the ride comes one meter closer. */
  readonly sideways: number;
  /** How far the ride has come by then. */
  readonly distance: number;
}

/** Part of the canal that turns to one side. */
interface Bend {
  readonly from: number;
  readonly length: number;
  /** From -1, to the left, to 1, to the right. */
  readonly strength: number;
}

const { rowCount, rowDepth } = sewer;
/** Nobody plays that long, so no canal has to be longer. */
const longestGameSeconds = 70;
const staggerSteps = 12;
/** A thrown pawn loses this much speed per second, so that it covers one row. */
const throwFriction = sewer.throwSpeed ** 2 / (2 * rowDepth);
/** Of everything that does not reach from wall to wall. */
const laneThingHalfWidth = 0.6;
/** Two bodies side by side that touch each other. */
const bodyWidth = 2 * bodyRadius;
/** Each pass halves what is left of an overlap that the wall caused. */
const makeRoomPasses = 4;

/** Where a row is. The first one is the furthest ahead. */
export function findRowZ(row: number): number {
  return round((row - 1) * rowDepth);
}

/** How often this pawn was hit so far. */
export function countHits(pawn: Pawn): number {
  if (hasFallen(pawn)) return rowCount;
  // Somebody who still slides counts as already there.
  const row = pawn.z / rowDepth + 1;
  return pawn.velocityZ > 0 ? Math.floor(row) + 1 : Math.round(row);
}

export function countLanes(figureCount: number): number {
  return Math.max(sewer.fewestLanes, figureCount);
}

/** Figures surf from minus this to this in x. The more of them, the wider. */
export function findCanalHalfWidth(figureCount: number): number {
  return (countLanes(figureCount) * sewer.laneWidth) / 2;
}

/**
 * The canal and everything in it. The same seed and the same number of figures
 * lead to the same ride.
 */
export class Canal {
  readonly halfWidth: number;
  /** See `SewerDetails`. */
  endsAt = Infinity;
  readonly #plans: readonly Plan[];
  readonly #bends: readonly Bend[];

  constructor(seed: number, figureCount: number) {
    this.halfWidth = findCanalHalfWidth(figureCount);
    const random = createRandom(seed);
    this.#bends = planBends(random);
    this.#plans = planObstacles(random, figureCount);
  }

  /** How far the ride has come, in whole millimeters. */
  distanceAt(step: number): number {
    const seconds = Math.min(step, this.endsAt) / stepsPerSecond;
    const ridden = findDistance(sewer, seconds);
    const rest = Math.max(0, step - this.endsAt) / stepsPerSecond;
    if (rest === 0) return ridden;
    // Slows down evenly within one second.
    const speed = this.speedAt(this.endsAt);
    const braking = Math.min(1, rest);
    const slower = speed - sewer.victorySpeed;
    return round(
      ridden +
        sewer.victorySpeed * rest +
        slower * (braking - (braking * braking) / 2),
    );
  }

  speedAt(step: number): number {
    const moved = this.distanceAt(step) - this.distanceAt(step - 1);
    return round(moved * stepsPerSecond);
  }

  /** How sharply the canal turns there, from -1, left, to 1, right. */
  bendAt(distance: number): number {
    const bend = this.#bends.find(
      ({ from, length }) => distance >= from && distance < from + length,
    );
    if (!bend) return 0;
    const share = (distance - bend.from) / bend.length;
    return bend.strength * 4 * share * (1 - share);
  }

  /** Everything between coming into sight and being gone. */
  obstaclesAt(step: number): SewerObstacle[] {
    const distance = this.distanceAt(step);
    const obstacles: SewerObstacle[] = [];
    for (const plan of this.#plans) {
      const ahead = plan.distance - distance;
      if (ahead > sewer.sight) break;
      if (ahead < -10) continue;
      const isWide = plan.kind === "PIPE" || plan.kind === "BEAM";
      const halfWidth = isWide ? this.halfWidth : laneThingHalfWidth;
      obstacles.push({
        id: plan.id,
        kind: plan.kind,
        x: bounce(plan.x - plan.sideways * ahead, this.halfWidth - halfWidth),
        z: round(-ahead),
        halfWidth,
        ...shapes[plan.kind],
      });
    }
    return obstacles;
  }

  /** Moves all pawns by one step. Whoever is hit in the last row is out. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    const speed = this.speedAt(step);
    const bend = this.bendAt(this.distanceAt(step));
    // Everybody wants to go straight on, the canal does not.
    const drift =
      (-bend * sewer.strongestDrift * Math.min(1, speed / 12)) / stepsPerSecond;
    const arena: Arena = {
      halfWidth: this.halfWidth,
      halfDepth: rowCount * rowDepth,
      edge: "WALL",
    };
    const wishes = pawns.map((pawn, index) => steer(pawn, inputs[index]));
    // Forwards and backwards, nobody has a say. So the common rules only move
    // everybody sideways, up and down.
    const carried = pawns.map((pawn) =>
      hasFallen(pawn) ? pawn : { ...pawn, x: pawn.x + drift, velocityZ: 0 },
    );
    const moved = movePawns(carried, wishes, arena).map((pawn, index) =>
      surf(pawn, pawns[index] as Pawn, inputs[index]),
    );
    makeRoom(moved, this.halfWidth - bodyRadius);
    // Whoever has already won cannot lose anymore.
    if (isDecided(pawns)) return moved;
    const obstacles = this.obstaclesAt(step);
    return moved.map((pawn) =>
      obstacles.some((obstacle) => isHit(pawn, obstacle))
        ? throwBack(pawn)
        : pawn,
    );
  };
}

/** Side by side. The seed decides who gets which place. */
export function createSewerPawns(seed: number, figureCount: number): Pawn[] {
  const random = createRandom(seed);
  const halfWidth = findCanalHalfWidth(figureCount);
  const space = (2 * halfWidth) / figureCount;
  let places = Array.from({ length: figureCount }, (_, place) => place);
  return Array.from({ length: figureCount }, () => {
    const drawn = drawFrom(random, places);
    places = places.filter((place) => place !== drawn);
    const x = (drawn + 0.5) * space - halfWidth;
    return look(createPawn(x, findRowZ(0)), x < 0 ? 1 : -1);
  });
}

export function createSewerRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { canal: Canal } {
  const seed = drawInteger(random, 0, 2 ** 31 - 1);
  const canal = new Canal(seed, figureCount);
  const survivors = new Survivors(figureCount);
  return {
    canal,
    pawns: createSewerPawns(seed, figureCount),
    get details(): SewerDetails {
      const { endsAt } = canal;
      return { seed, figureCount, ...(endsAt !== Infinity && { endsAt }) };
    },
    step: (pawns, inputs, step) => {
      const moved = canal.move(pawns, inputs, step);
      survivors.watch(moved);
      if (survivors.isOver && canal.endsAt === Infinity) {
        canal.endsAt = step + sewer.runOutSteps;
      }
      return moved;
    },
    get isOver() {
      return survivors.isOver;
    },
    rank: () => survivors.rank(),
  };
}

/** What a player wants, in terms of walking. */
function steer(pawn: Pawn, input: Input = idle): Input {
  const isDown = wantsToDuck(pawn, input);
  return {
    ...input,
    x: isDown ? input.x * sewer.duckingPace : input.x,
    z: 0,
    // Up is where the ceiling is, so the key for it jumps as well.
    jump: !isDown && (input.jump || input.z < 0),
    shove: !isDown && input.shove,
  };
}

/** In the air and after a hit, nobody can. */
function wantsToDuck(pawn: Pawn, input: Input = idle): boolean {
  return input.z > 0 && pawn.y === 0 && pawn.staggerSteps === 0;
}

/** Nobody runs on a cover, everybody only slides sideways. */
function surf(moved: Pawn, before: Pawn, input: Input = idle): Pawn {
  if (hasFallen(before)) return moved;
  const slowed = Math.max(0, before.velocityZ - throwFriction / stepsPerSecond);
  const z = before.z + slowed / stepsPerSecond;
  const isSliding = slowed > 0;
  const nearestRow = Math.round(before.z / rowDepth + 1);
  const pawn: Pawn = {
    ...moved,
    // Rounding must not add up, so whoever stops does that exactly in a row.
    z: isSliding ? round(z) : findRowZ(nearestRow),
    velocityZ: round(slowed),
  };
  const side =
    pawn.staggerSteps === 0 && input.x !== 0 ? input.x : before.facingX;
  const looking = look(pawn, side);
  return wantsToDuck(before, input) && moved.y === 0
    ? { ...looking, isDucking: true }
    : looking;
}

/** Everybody stands sideways and looks where they steer. */
function look(pawn: Pawn, side: number): Pawn {
  return { ...pawn, facingX: side < 0 ? -0.64 : 0.64, facingZ: 0.768 };
}

/**
 * Whoever is thrown back may land on somebody. They only make room sideways,
 * because being pushed into another row would count as a hit.
 */
function makeRoom(pawns: Pawn[], widest: number): void {
  for (let pass = 0; pass < makeRoomPasses; pass++) {
    pawns.forEach((pawn, index) => {
      for (const other of pawns.slice(index + 1)) {
        if (hasFallen(pawn) || hasFallen(other)) continue;
        const depth = other.z - pawn.z;
        const width = Math.sqrt(Math.max(0, bodyWidth ** 2 - depth ** 2));
        const missing = width - Math.abs(other.x - pawn.x);
        if (missing <= 0) continue;
        const side = other.x < pawn.x ? -1 : 1;
        pawn.x = keepWithin(pawn.x - (side * missing) / 2, widest);
        other.x = keepWithin(other.x + (side * missing) / 2, widest);
      }
    });
  }
  for (const pawn of pawns) pawn.x = round(pawn.x);
}

/** Rats turn around at the wall. Between -limit and limit, nothing happens. */
function bounce(x: number, limit: number): number {
  // Whatever reaches from wall to wall has nowhere to go.
  if (limit === 0) return 0;
  const lap = 4 * limit;
  const way = (((x + limit) % lap) + lap) % lap;
  return round(way <= 2 * limit ? way - limit : 3 * limit - way);
}

function keepWithin(value: number, limit: number): number {
  return Math.min(limit, Math.max(-limit, value));
}

/** Whoever still slides back is safe, one obstacle never hits twice. */
function isHit(pawn: Pawn, obstacle: SewerObstacle): boolean {
  if (hasFallen(pawn) || pawn.velocityZ > 0) return false;
  const { reach, duckingHeight, standingHeight } = sewer;
  const height = pawn.isDucking ? duckingHeight : standingHeight;
  return (
    Math.abs(pawn.z - obstacle.z) < obstacle.halfDepth + reach &&
    Math.abs(pawn.x - obstacle.x) < obstacle.halfWidth + reach &&
    pawn.y < obstacle.top &&
    pawn.y + height > obstacle.bottom
  );
}

function throwBack(pawn: Pawn): Pawn {
  if (countHits(pawn) >= rowCount - 1) return takeOut(pawn);
  const { isDucking, ...standing } = pawn;
  return { ...standing, velocityZ: sewer.throwSpeed, staggerSteps };
}

/** Left and right take turns, with straight parts in between. */
function planBends(random: Random): Bend[] {
  const bends: Bend[] = [];
  const end = findDistance(sewer, longestGameSeconds) + sewer.sight;
  const { shortestBend, longestBend } = sewer;
  let side = random() < 0.5 ? -1 : 1;
  let from = 12;
  while (from < end) {
    const length = shortestBend + random() * (longestBend - shortestBend);
    bends.push({ from, length, strength: side * (0.55 + 0.45 * random()) });
    from += length + random() * 14;
    // Now and then, it goes on in the same direction.
    if (random() < 0.8) side = -side;
  }
  return bends;
}

/** Decides in advance what is in the way, one row after the other. */
function planObstacles(random: Random, figureCount: number): Plan[] {
  const plans: Plan[] = [];
  const laneCount = countLanes(figureCount);
  const halfWidth = findCanalHalfWidth(figureCount);
  const toX = (lane: number) => (lane + 0.5) * sewer.laneWidth - halfWidth;
  const add = (kind: ObstacleKind, at: number, x = 0, sideways = 0) =>
    plans.push({
      id: plans.length,
      kind,
      x: round(x),
      sideways,
      distance: findDistance(sewer, at),
    });
  let latest: ObstacleKind | undefined;
  for (
    let at: number = sewer.calmSeconds;
    at < longestGameSeconds;
    at += findGap(at, figureCount) * (0.88 + 0.24 * random())
  ) {
    // The same thing three times in a row would be dull, twice is a trap.
    const kinds: ObstacleKind[] = ["PIPE", "BEAM", "FATBERG", "RATS"];
    const kind = drawFrom(random, [
      ...kinds,
      ...kinds.filter((other) => other !== latest),
      ...kinds.filter((other) => other !== latest),
    ]);
    latest = kind;
    if (kind === "PIPE" || kind === "BEAM") {
      add(kind, at);
    } else if (kind === "RATS") {
      const lane = drawInteger(random, 0, laneCount - 1);
      const side = random() < 0.5 ? -1 : 1;
      add(kind, at, toX(lane), side * (0.05 + 0.08 * random()));
    } else {
      // Two fit into one free lane, so nobody is hit just for want of space.
      const fewestFree = Math.ceil(figureCount / 2);
      const isEasy = at < sewer.easySeconds;
      const most = Math.max(1, laneCount - fewestFree - (isEasy ? 1 : 0));
      let free = Array.from({ length: laneCount }, (_, lane) => lane);
      for (let left = drawInteger(random, 1, most); left > 0; left--) {
        const lane = drawFrom(random, free);
        free = free.filter((other) => other !== lane);
        add(kind, at, toX(lane));
      }
    }
  }
  return plans;
}

/** How many seconds are left until the next obstacle. */
function findGap(at: number, figureCount: number): number {
  const { hecticAfter, hecticPerFigure } = sewer;
  const share = Math.min(1, at / (hecticAfter - hecticPerFigure * figureCount));
  return sewer.firstGap + (sewer.lastGap - sewer.firstGap) * share;
}
