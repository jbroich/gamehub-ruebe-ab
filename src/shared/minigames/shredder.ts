// Häcksler: a conveyor belt pulls everybody towards the blades at its far end.
// Crates and barrels come along with it, and whoever is left last wins.

import {
  bodyRadius,
  createPawn,
  hasFallen,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawFrom, drawInteger } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters, speeds in meters per second. */
export const shredder = {
  /** The part of the belt where figures run, centered at 0. */
  halfDepth: 6,
  /** Everybody starts here. The blades leave three seconds to find the keys. */
  startZ: 2,
  /** Here, crates and barrels come into view, before anybody can touch them. */
  entryZ: 11,
  startSpeed: 2.5,
  /** At first, the belt quickly gets fast enough that every mistake costs. */
  warmUpSeconds: 10,
  warmUpAcceleration: 0.15,
  /** From then on, slowly. Once it outruns the figures, nobody lasts long. */
  acceleration: 0.045,
  laneWidth: 1.5,
  /**
   * How likely something comes along in each lane, compared to the others. At the
   * rails, nobody can shove from one side, and that has its price. It is higher
   * on a wider belt, where more is going on in the middle.
   *
   * Everybody needs a lane, so the first belt that has enough of them is used.
   */
  laneLoads: [
    [3, 2, 2, 3],
    [4, 2, 2, 2, 4],
    [5, 3, 2, 2, 3, 5],
  ],
  crate: { halfWidth: 0.6, halfDepth: 0.6, height: 0.85 },
  barrel: { halfWidth: 0.6, halfDepth: 0.35, height: 0.7 },
  barrelShare: 0.3,
  /** Barrels roll, so they are this much faster than the belt. */
  barrelSpeed: 1.3,
  /**
   * Between two rows. Enough to land and jump again, and enough that no barrel
   * catches up with the row in front of it before the blades do.
   */
  smallestGap: 5.5,
  largestGap: 8,
  fewestBlockedLanes: 1,
  /** One lane is always free, so jumping is never the only way. */
  fewestFreeLanes: 1,
  /** Up to here on the belt, one lane more is free. */
  easyDistance: 40,
  /** Pages have to know that the belt stops before it does. */
  runOutSteps: 20,
} as const;

/** Whoever gets this far touches the blades. */
export const bladesZ = -(shredder.halfDepth - bodyRadius);
/** Whoever gets this far cannot run any further. */
export const frontZ = shredder.halfDepth - bodyRadius;

/** Nobody plays that long, so no belt has to be longer. */
const longestGameSeconds = 70;

/** What pages have to know. Everything else follows from the number of the step. */
export interface ShredderDetails {
  seed: number;
  /** How many figures play decides how wide the belt is. */
  figureCount: number;
  /** The last step in which the belt moves, known shortly before. */
  stopsAt?: number;
}

export interface BeltItem extends Obstacle {
  /** Stays the same while the item is on the belt. */
  id: number;
  kind: "CRATE" | "BARREL";
}

interface Load {
  id: number;
  kind: BeltItem["kind"];
  x: number;
  /** How far the belt has moved when the item comes into view. */
  distance: number;
}

/** Figures run from minus this to this in x. The more of them, the wider. */
export function findHalfWidth(figureCount: number): number {
  return (findLaneLoads(figureCount).length * shredder.laneWidth) / 2;
}

/**
 * The belt and everything on it. The same seed and the same number of figures
 * lead to the same belt.
 */
export class Belt {
  /** See `findHalfWidth`. */
  readonly halfWidth: number;
  /** The last step in which it moves. */
  stopsAt = Infinity;
  readonly #loads: readonly Load[];

  constructor(seed: number, figureCount: number) {
    this.halfWidth = findHalfWidth(figureCount);
    this.#loads = loadBelt(seed, figureCount);
  }

  /** How far it has moved since the start, in whole millimeters. */
  distanceAt(step: number): number {
    return findDistance(Math.min(step, this.stopsAt) / stepsPerSecond);
  }

  speedAt(step: number): number {
    const moved = this.distanceAt(step) - this.distanceAt(step - 1);
    return round(moved * stepsPerSecond);
  }

  /** Everything between coming into view and the blades. */
  itemsAt(step: number): BeltItem[] {
    const distance = this.distanceAt(step);
    const items: BeltItem[] = [];
    for (const load of this.#loads) {
      if (load.distance > distance) break;
      const isBarrel = load.kind === "BARREL";
      const size = isBarrel ? shredder.barrel : shredder.crate;
      const moved =
        (distance - load.distance) * (isBarrel ? shredder.barrelSpeed : 1);
      const z = round(shredder.entryZ - moved);
      if (z + size.halfDepth <= -shredder.halfDepth) continue;
      items.push({ id: load.id, kind: load.kind, x: load.x, z, ...size });
    }
    return items;
  }

  /** Moves all pawns by one step. Whoever touches the blades falls for good. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    const arena: Arena = {
      halfWidth: this.halfWidth,
      halfDepth: shredder.halfDepth,
      edge: "WALL",
      obstacles: this.itemsAt(step),
    };
    const distance = this.distanceAt(step) - this.distanceAt(step - 1);
    // The velocity of a pawn is relative to the belt, also in the air. So a jump
    // is no way to escape it.
    const carried = pawns.map((pawn) =>
      hasFallen(pawn) ? pawn : { ...pawn, z: pawn.z - distance },
    );
    // The winner must not end like everybody else while the belt runs out.
    const isDecided = pawns.filter((pawn) => !hasFallen(pawn)).length <= 1;
    const speed = this.speedAt(step);
    return movePawns(carried, inputs, arena).map((moved, position) => {
      if (hasFallen(moved)) return moved;
      if (moved.z <= bladesZ && !isDecided) return shred(moved);
      const wasFalling = (pawns[position]?.velocityY ?? 0) < 0;
      // With the key held down, a pawn takes off again in the same step.
      const pawn = wasFalling && moved.velocityY >= 0 ? land(moved) : moved;
      // Whoever runs on the spot keeps up with the belt. Other pages have to
      // know that, to guess what happens next.
      return pawn.z === frontZ ? { ...pawn, velocityZ: speed } : pawn;
    });
  };
}

/** Side by side. The seed decides who gets which place, as they never are equal. */
export function createShredderPawns(seed: number, figureCount: number): Pawn[] {
  const random = createRandom(seed);
  const halfWidth = findHalfWidth(figureCount);
  const space = (2 * halfWidth) / figureCount;
  let places = Array.from({ length: figureCount }, (_, place) => place);
  return Array.from({ length: figureCount }, () => {
    const drawn = drawFrom(random, places);
    places = places.filter((place) => place !== drawn);
    return createPawn((drawn + 0.5) * space - halfWidth, shredder.startZ);
  });
}

export function createShredderRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { belt: Belt } {
  const seed = drawInteger(random, 0, 2 ** 31 - 1);
  const belt = new Belt(seed, figureCount);
  /** From worst to best. */
  const shredded: number[][] = [];
  let remaining = Array.from({ length: figureCount }, (_, index) => index);

  return {
    belt,
    pawns: createShredderPawns(seed, figureCount),
    get details(): ShredderDetails {
      const { stopsAt } = belt;
      return { seed, figureCount, ...(stopsAt !== Infinity && { stopsAt }) };
    },
    step: (pawns, inputs, step) => {
      const moved = belt.move(pawns, inputs, step);
      const isGone = (index: number) => hasFallen(moved[index] as Pawn);
      const gone = remaining.filter(isGone);
      if (gone.length > 0) shredded.push(gone);
      remaining = remaining.filter((index) => !isGone(index));
      if (remaining.length <= 1 && belt.stopsAt === Infinity) {
        belt.stopsAt = step + shredder.runOutSteps;
      }
      return moved;
    },
    get isOver() {
      return remaining.length <= 1;
    },
    rank: () =>
      [remaining, ...shredded.toReversed()].filter(({ length }) => length > 0),
  };
}

function findLaneLoads(figureCount: number): readonly number[] {
  const loads = shredder.laneLoads.find(({ length }) => length >= figureCount);
  if (!loads) throw new RangeError(`No belt has room for ${figureCount}`);
  return loads;
}

function findDistance(seconds: number): number {
  const { startSpeed, warmUpSeconds, warmUpAcceleration, acceleration } =
    shredder;
  const early = Math.min(seconds, warmUpSeconds);
  const late = seconds - early;
  return round(
    startSpeed * seconds +
      warmUpAcceleration * early * (early / 2 + late) +
      (acceleration * late * late) / 2,
  );
}

/**
 * Whoever lands has to start running again. If jumping cost nothing, holding the
 * key would beat looking where the crates are.
 */
function land(pawn: Pawn): Pawn {
  return { ...pawn, velocityX: 0, velocityZ: 0 };
}

/** Falling is how all games show who is out, so nobody has to send it. */
function shred(pawn: Pawn): Pawn {
  return { ...pawn, y: -0.1, velocityX: 0, velocityY: 0, velocityZ: 0 };
}

/** Decides in advance what comes along with the belt, row by row. */
function loadBelt(seed: number, figureCount: number): Load[] {
  const random = createRandom(seed);
  const loads: Load[] = [];
  const laneLoads = findLaneLoads(figureCount);
  const halfWidth = findHalfWidth(figureCount);
  const length = findDistance(longestGameSeconds);
  const { smallestGap, largestGap } = shredder;
  let distance = 0;
  while (distance < length) {
    const most =
      laneLoads.length -
      shredder.fewestFreeLanes -
      (distance < shredder.easyDistance ? 1 : 0);
    let blocked = drawInteger(random, shredder.fewestBlockedLanes, most);
    // Every lane is in here as often as its load says.
    let free = laneLoads.flatMap((load, lane) =>
      Array.from({ length: load }, () => lane),
    );
    for (; blocked > 0; blocked--) {
      const lane = drawFrom(random, free);
      free = free.filter((other) => other !== lane);
      loads.push({
        id: loads.length,
        kind: random() < shredder.barrelShare ? "BARREL" : "CRATE",
        x: round((lane + 0.5) * shredder.laneWidth - halfWidth),
        distance: round(distance),
      });
    }
    distance += smallestGap + random() * (largestGap - smallestGap);
  }
  return loads;
}
