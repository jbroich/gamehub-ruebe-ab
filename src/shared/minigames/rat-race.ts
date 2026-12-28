// Rattenrennen: a race on fat sewer rats through a backyard full of rubbish. The
// rats run by themselves, and not always to where their riders want to go.

import {
  createPawn,
  findGround,
  round,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawFrom, drawInteger, type Random } from "../random.ts";
import {
  approach,
  fall,
  packKeys,
  roundVehicle,
  separateVehicles,
  turnBy,
  turnTowards,
  unpackKeys,
  type Handling,
  type Hull,
} from "../vehicle.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const ratRace = {
  /** From the start to the drain. Everybody runs to the east. */
  length: 176,
  halfDepth: 4.2,
  /** As cosine and sine: so far a rat turns aside while it runs on. */
  steering: { along: 0.8, aside: 0.6 },
  jumpSpeed: 8.6,
  /** A rat that jumps from a standstill at least gets over a bag that way. */
  slowestJump: 3.8,
  /** From here on, there is nothing in its way anymore. */
  freeHeight: 0.5,
  /** What is only this much higher than its feet, it climbs. */
  step: 0.15,
  /** Rats hate to be last. So much faster they are for every meter behind. */
  envy: 0.022,
  mostEnvy: 0.3,
  /** Hitting something faster than this throws a rat off its stride. */
  crashSpeed: 3.6,
  crashSteps: 14,
  bite: { reach: 2.1, push: 3, coolDown: 66 },
  /** A bitten rat goes mad: it runs faster, but nobody steers it. */
  madness: { steps: 40, speed: 1.32, swerveSteps: 13 },
  /** A rat smells food from far away and stops for it once it is close. */
  food: { smell: 2.3, ahead: 6, mouth: 1.05, steps: 54, kick: 9 },
  grease: { radius: 1.25 },
  /** After the first one arrived, the others have so much time left. */
  overtime: 4 * stepsPerSecond,
} as const;

const running: Handling = {
  topSpeed: 6.5,
  reverseSpeed: 0,
  acceleration: 10,
  braking: 13,
  turnSpeed: 5,
  grip: 26,
};
const slipping: Handling = {
  ...running,
  acceleration: 3,
  braking: 2,
  turnSpeed: 1.6,
  grip: 2.5,
};

/** For cheese, every rat stops on the spot. */
const eating: Handling = { ...running, braking: 40 };

/** Long and fat, all the same. Only the riders differ. */
export const ratHull: Hull = {
  circles: [
    { ahead: 0.4, radius: 0.42 },
    { ahead: -0.4, radius: 0.42 },
  ],
  weight: 1,
};
/** From the middle of a rat to the tip of its nose. */
export const noseLength = 0.82;

export interface RatRaceDetails {
  readonly seed: number;
  readonly figureCount: number;
}

export type RubbishKind = "BIN" | "BAG" | "FENCE";

/** Something to run into. */
export interface Rubbish extends Obstacle {
  readonly id: number;
  readonly kind: RubbishKind;
}

/** Something on the ground. Nobody bumps into it, but no rat can ignore it. */
export interface Spot {
  readonly id: number;
  readonly kind: "FOOD" | "GREASE";
  readonly x: number;
  readonly z: number;
}

const sizes: Record<RubbishKind, Omit<Obstacle, "x" | "z">> = {
  /** Too high for every rat. */
  BIN: { halfWidth: 0.55, halfDepth: 0.72, height: 1.4 },
  BAG: { halfWidth: 0.42, halfDepth: 0.72, height: 0.5 },
  /** From one side of the yard to the other. */
  FENCE: { halfWidth: 0.16, halfDepth: ratRace.halfDepth, height: 0.5 },
};
/** So many things fit next to each other. */
const slotCount = 5;
const slotDepth = (2 * ratRace.halfDepth) / slotCount;
const firstRow = 15;
const smallestGap = 8.5;
const largestGap = 10.5;
/** Nothing is that close to the drain, so the last meters are a sprint. */
const lastRow = ratRace.length - 9;

export interface RatState {
  /** For how many more steps nobody can steer it. */
  readonly madness: number;
  /** For how many more steps it eats, unless its rider kicks it. */
  readonly appetite: number;
  readonly keys: Input;
  /** What it has already smelled long enough, by its number, or -1. */
  readonly knownFood: number;
  /** Arrived as first, second and so on, or 0. */
  readonly place: number;
}

export function readRat({ ride }: Pawn): RatState {
  const [madness = 0, appetite = 0] = ride?.gauges ?? [];
  const [keys = 4, knownFood = -1, place = 0] = ride?.marks ?? [];
  return { madness, appetite, keys: unpackKeys(keys), knownFood, place };
}

function writeRat(pawn: Pawn, state: RatState): Pawn {
  const { madness, appetite, keys, knownFood, place } = state;
  return {
    ...pawn,
    ride: {
      gauges: [madness, appetite],
      marks: [packKeys(keys), knownFood, place],
    },
  };
}

/** The yard and everything in it. The same seed leads to the same one. */
export class Yard {
  readonly rubbish: readonly Rubbish[];
  readonly spots: readonly Spot[];

  constructor(seed: number) {
    const { rubbish, spots } = fillYard(createRandom(seed));
    this.rubbish = rubbish;
    this.spots = spots;
  }

  /** Everything whose middle is between two places along the way. */
  rubbishBetween(fromX: number, toX: number): Rubbish[] {
    return this.rubbish.filter(({ x }) => x >= fromX && x <= toX);
  }

  /** Moves all rats by one step. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    const places = pawns.map(({ x }) => x);
    const first = Math.max(...places);
    const rubbish = this.rubbishBetween(Math.min(...places) - 4, first + 4);
    const moved = pawns.map((pawn, position) => {
      const input = inputs[position];
      const rat = readRat(pawn);
      // Without any news, everybody keeps their keys.
      const keys = input ?? rat.keys;
      const swerve = step + position * 17;
      return this.#run(pawn, keys, { rubbish, first, swerve });
    });
    bite(moved, pawns);
    const obstacles = rubbish.map((thing) => ({
      ...thing,
      height: thing.height - ratRace.step,
    }));
    const { halfDepth, length } = ratRace;
    const bounds = {
      fromX: -3,
      toX: length + 20,
      fromZ: -halfDepth,
      toZ: halfDepth,
    };
    const hulls = moved.map(() => ratHull);
    const crashes = separateVehicles(moved, hulls, { obstacles, bounds }, 0.25);
    for (const { vehicle, obstacle, speed } of crashes) {
      const pawn = moved[vehicle];
      if (!pawn || obstacle === undefined) continue;
      if (speed < ratRace.crashSpeed || pawn.staggerSteps > 0) continue;
      pawn.staggerSteps = ratRace.crashSteps;
      // That brings every rat back to its senses.
      moved[vehicle] = writeRat(pawn, { ...readRat(pawn), madness: 0 });
    }
    return arrive(
      moved.map((pawn) => {
        const feet = pawn.y + ratRace.step;
        const ground = findGround(pawn.x, pawn.z, feet, { obstacles: rubbish });
        return fall(pawn, ground);
      }),
    ).map(roundVehicle);
  };

  #run(
    pawn: Pawn,
    keys: Input,
    around: {
      rubbish: readonly Rubbish[];
      /** How far the first one is. */
      first: number;
      /** Decides to which side a mad rat runs. */
      swerve: number;
    },
  ): Pawn {
    const before = readRat(pawn);
    const isNewJump = keys.jump && !before.keys.jump;
    const isGrounded = pawn.velocityY === 0;
    const passed: Pawn = {
      ...pawn,
      staggerSteps: Math.max(0, pawn.staggerSteps - 1),
      shoveCoolDownSteps: Math.max(0, pawn.shoveCoolDownSteps - 1),
    };
    let rat: RatState = {
      ...before,
      keys,
      madness: Math.max(0, before.madness - 1),
    };
    const go = (
      next: Pawn,
      aim: readonly [x: number, z: number],
      speed: number,
      handling: Handling,
    ) => {
      const turn = turnTowards(next, aim[0], aim[1], handling);
      return gallop(next, turn, running.topSpeed * speed, handling);
    };

    if (rat.place > 0) {
      // Everybody gets a place to stop at, so that nobody is in the way.
      const stop = ratRace.length + 12 - 1.8 * rat.place;
      const speed = Math.min(1, Math.max(0, (stop - pawn.x) / 3));
      return writeRat(go(passed, [1, 0], speed, running), rat);
    }
    if (!isGrounded) {
      const { slowestJump, freeHeight } = ratRace;
      const isFree = passed.y > freeHeight;
      const velocityX = isFree
        ? Math.max(slowestJump, passed.velocityX)
        : passed.velocityX;
      const x = passed.x + velocityX / stepsPerSecond;
      const z = passed.z + passed.velocityZ / stepsPerSecond;
      return writeRat({ ...passed, velocityX, x, z }, rat);
    }
    const handling = this.#isInGrease(pawn) ? slipping : running;
    if (passed.staggerSteps > 0) {
      const { facingX, facingZ } = passed;
      return writeRat(go(passed, [facingX, facingZ], 0, handling), rat);
    }

    const isMad = rat.madness > 0;
    const smell = isMad ? undefined : this.#findSmell(pawn, rat);
    const { mouth, steps, kick } = ratRace.food;
    const isEating =
      smell && (rat.appetite > 0 || findWay(pawn, smell).distance < mouth);
    if (isEating) {
      const left = rat.appetite > 0 ? rat.appetite : steps;
      const appetite = Math.max(0, left - 1 - (isNewJump ? kick : 0));
      const knownFood = appetite === 0 ? smell.id : rat.knownFood;
      rat = { ...rat, appetite, knownFood };
      if (appetite > 0) {
        const { x, z, distance } = findWay(pawn, smell);
        const isThere = distance < 0.7;
        return writeRat(
          go(passed, isThere ? [1, 0] : [x, z], isThere ? 0 : 0.3, eating),
          rat,
        );
      }
    } else rat = { ...rat, appetite: 0 };

    const blocking = around.rubbish.find((thing) => isInFront(thing, pawn));
    // Whoever cannot get any further climbs, or looks for another way.
    const isStuck = blocking !== undefined && pawn.velocityX < 3;
    const canClimb = blocking !== undefined && blocking.height < 1;
    // In front of a bin, jumping would only keep it from going around.
    const wantsToJump = isNewJump && !isMad && !(isStuck && !canClimb);
    if (wantsToJump || (isStuck && canClimb)) {
      return writeRat({ ...passed, velocityY: ratRace.jumpSpeed }, rat);
    }

    let side = Math.sign(keys.z);
    if (isMad) {
      const { swerveSteps } = ratRace.madness;
      side = Math.floor(around.swerve / swerveSteps) % 2 === 0 ? 1 : -1;
    } else if (side === 0 && smell) {
      // Its nose decides whenever nobody else does.
      const missing = smell.z - pawn.z;
      side = Math.abs(missing) < 0.2 ? 0 : Math.sign(missing) * 0.7;
    }
    if (blocking && isStuck && side === 0) {
      const row = around.rubbish.filter(({ x }) => x === blocking.x);
      side = findWayOut(row, pawn);
    }
    // Whoever runs against the wall only runs along it.
    const { halfDepth } = ratRace;
    if (side * pawn.z > halfDepth - 0.75) side = 0;
    const { along, aside } = ratRace.steering;
    const aim = isStuck
      ? ([0, side < 0 ? -1 : 1] as const)
      : normalize(side === 0 ? 1 : along, side * aside);
    const behind = around.first - pawn.x;
    const envy = Math.min(ratRace.mostEnvy, behind * ratRace.envy);
    const speed = (1 + envy) * (isMad ? ratRace.madness.speed : 1);
    return writeRat(go(passed, aim, speed, handling), rat);
  }

  /** The food a rat cannot get out of its head, if there is any. */
  #findSmell(pawn: Pawn, { knownFood, appetite }: RatState): Spot | undefined {
    const { smell, ahead } = ratRace.food;
    // Whoever has begun does not care about anything else.
    const behind = appetite > 0 ? 2 : 0.6;
    return this.spots.find(
      ({ id, kind, x, z }) =>
        kind === "FOOD" &&
        id !== knownFood &&
        x > pawn.x - behind &&
        x < pawn.x + ahead &&
        Math.abs(z - pawn.z) < smell,
    );
  }

  #isInGrease(pawn: Pawn): boolean {
    return this.spots.some(
      (spot) =>
        spot.kind === "GREASE" && isWithin(pawn, spot, ratRace.grease.radius),
    );
  }
}

/**
 * Wheels roll to where they point, but legs do not. So whoever presses against a
 * wall or another rat still gets ahead as fast as before.
 */
function gallop(
  pawn: Pawn,
  turn: number,
  topSpeed: number,
  { turnSpeed, acceleration, braking, grip }: Handling,
): Pawn {
  const turned = turnBy(pawn, (turn * turnSpeed) / stepsPerSecond);
  const { facingX, facingZ, velocityX, velocityZ } = turned;
  const speed = Math.max(
    velocityX * facingX + velocityZ * facingZ,
    velocityX / Math.max(0.5, facingX),
  );
  const isFaster = topSpeed > speed;
  const change = (isFaster ? acceleration : braking) / stepsPerSecond;
  const goal = approach(speed, topSpeed, change);
  const missingX = facingX * goal - velocityX;
  const missingZ = facingZ * goal - velocityZ;
  const missing = Math.sqrt(missingX * missingX + missingZ * missingZ);
  const limit = Math.max(grip, change * stepsPerSecond) / stepsPerSecond;
  const share = missing > limit ? limit / missing : 1;
  const next = {
    ...turned,
    velocityX: velocityX + missingX * share,
    velocityZ: velocityZ + missingZ * share,
  };
  next.x += next.velocityX / stepsPerSecond;
  next.z += next.velocityZ / stepsPerSecond;
  return next;
}

/** Side by side. The seed decides who gets which place. */
export function createRats(seed: number, figureCount: number): Pawn[] {
  const random = createRandom(seed + 1);
  const space = (2 * ratRace.halfDepth) / figureCount;
  let places = Array.from({ length: figureCount }, (_, place) => place);
  return Array.from({ length: figureCount }, () => {
    const drawn = drawFrom(random, places);
    places = places.filter((place) => place !== drawn);
    const z = (drawn + 0.5) * space - ratRace.halfDepth;
    return {
      ...createPawn(0, z),
      facingX: 1,
      facingZ: 0,
      ride: { gauges: [0, 0], marks: [4, -1, 0] },
    };
  });
}

export function createRatRaceRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { yard: Yard } {
  const seed = drawInteger(random, 0, 2 ** 31 - 1);
  const yard = new Yard(seed);
  const details: RatRaceDetails = { seed, figureCount };
  const start = createRats(seed, figureCount);
  let latest: readonly Pawn[] = start;
  let endsAt = Infinity;
  let isOver = false;

  return {
    yard,
    details,
    pawns: start,
    step: (pawns, inputs, step) => {
      const moved = yard.move(pawns, inputs, step);
      if (isOver) return moved;
      latest = moved;
      const arrived = moved.filter((pawn) => readRat(pawn).place > 0).length;
      if (arrived > 0 && endsAt === Infinity) {
        endsAt = step + ratRace.overtime;
      }
      isOver = arrived >= figureCount - 1 || step >= endsAt;
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank: () => rankRats(latest),
  };
}

/** Whoever arrived first, and then whoever got furthest. */
export function rankRats(pawns: readonly Pawn[]): number[][] {
  const scoreOf = (pawn: Pawn) => {
    const { place } = readRat(pawn);
    return place > 0 ? 1e6 - place : pawn.x;
  };
  const scores = pawns.map(scoreOf);
  return [...new Set(scores)]
    .toSorted((one, other) => other - one)
    .map((score) =>
      [...scores.keys()].filter((position) => scores[position] === score),
    );
}

/** Gives a place to everybody who gets to the drain in this step. */
function arrive(pawns: readonly Pawn[]): Pawn[] {
  const isNew = (pawn: Pawn) =>
    pawn.x >= ratRace.length && readRat(pawn).place === 0;
  const known = pawns.filter((pawn) => readRat(pawn).place > 0).length;
  return pawns.map((pawn) => {
    if (!isNew(pawn)) return pawn;
    // Whoever is further by a nose was here first.
    const faster = pawns.filter((other) => isNew(other) && other.x > pawn.x);
    const place = known + faster.length + 1;
    return writeRat(pawn, { ...readRat(pawn), place, madness: 0 });
  });
}

/** Whoever presses the key lets the own rat bite the closest one. */
function bite(moved: Pawn[], before: readonly Pawn[]): void {
  const { reach, push, coolDown } = ratRace.bite;
  const bitten = new Map<number, { x: number; z: number }>();
  moved.forEach((pawn, position) => {
    const rat = readRat(pawn);
    const isNewPress =
      rat.keys.shove && !readRat(before[position] ?? pawn).keys.shove;
    const canBite =
      pawn.shoveCoolDownSteps === 0 &&
      pawn.staggerSteps === 0 &&
      rat.madness === 0 &&
      rat.appetite === 0 &&
      rat.place === 0;
    if (!isNewPress || !canBite) return;
    pawn.shoveCoolDownSteps = coolDown;
    const [victim] = [...moved.keys()]
      .filter((other) => other !== position)
      .map((other) => ({ other, ...findWay(pawn, moved[other] ?? pawn) }))
      .filter(
        ({ other, distance, x }) =>
          distance < reach &&
          // Nobody bites backwards.
          x > -0.6 &&
          readRat(moved[other] ?? pawn).place === 0,
      )
      .toSorted((one, other) => one.distance - other.distance);
    if (victim) bitten.set(victim.other, victim);
  });
  // Only now, so that two can bite each other.
  for (const [position, { x, z }] of bitten) {
    const pawn = moved[position];
    if (!pawn) continue;
    moved[position] = writeRat(
      {
        ...pawn,
        velocityX: pawn.velocityX + Math.max(0, x) * push,
        velocityZ: pawn.velocityZ + z * push,
      },
      { ...readRat(pawn), madness: ratRace.madness.steps, appetite: 0 },
    );
  }
}

type Place = Pick<Pawn, "x" | "z">;

function findWay(from: Place, to: Place) {
  const [x, z] = [to.x - from.x, to.z - from.z];
  const distance = Math.sqrt(x * x + z * z);
  return distance === 0
    ? { x: 0, z: 1, distance }
    : { x: x / distance, z: z / distance, distance };
}

function isWithin(pawn: Pawn, spot: Spot, radius: number): boolean {
  const [x, z] = [spot.x - pawn.x, spot.z - pawn.z];
  return pawn.y === 0 && x * x + z * z < radius * radius;
}

/** Whether a rat has its nose against something. */
function isInFront(thing: Rubbish, pawn: Pawn): boolean {
  const gap = thing.x - thing.halfWidth - pawn.x;
  return (
    gap > 0 &&
    gap < noseLength + 0.15 &&
    pawn.y < thing.height - ratRace.step &&
    Math.abs(thing.z - pawn.z) < thing.halfDepth + 0.4
  );
}

/** On which side of a rat the closest gap in a row of rubbish is. */
function findWayOut(row: readonly Rubbish[], { z }: Pawn): number {
  const gaps = row
    .flatMap((thing) =>
      [-1, 1].map((side) => thing.z + side * (thing.halfDepth + 0.45)),
    )
    .filter(
      (gap) =>
        Math.abs(gap) < ratRace.halfDepth - 0.4 &&
        row.every((thing) => Math.abs(gap - thing.z) > thing.halfDepth + 0.4),
    )
    .toSorted((one, other) => Math.abs(one - z) - Math.abs(other - z));
  return (gaps[0] ?? 0) < z ? -1 : 1;
}

function normalize(x: number, z: number): readonly [number, number] {
  const length = Math.sqrt(x * x + z * z);
  return [x / length, z / length];
}

/** Decides row by row what lies around. Somewhere, there is always a way. */
function fillYard(random: Random) {
  const rubbish: Rubbish[] = [];
  const spots: Spot[] = [];
  const add = (kind: RubbishKind, x: number, z: number) =>
    rubbish.push({
      id: rubbish.length,
      kind,
      x: round(x),
      z: round(z),
      ...sizes[kind],
    });
  const addSpot = (kind: Spot["kind"], x: number, z: number) =>
    spots.push({ id: spots.length, kind, x: round(x), z: round(z) });
  const zOf = (slot: number) => (slot - (slotCount - 1) / 2) * slotDepth;
  let sinceFence = 0;
  for (
    let x = firstRow;
    x < lastRow;
    x += smallestGap + random() * (largestGap - smallestGap)
  ) {
    sinceFence++;
    if (sinceFence > 2 && random() < 0.4) {
      sinceFence = 0;
      add("FENCE", x, 0);
      continue;
    }
    let free = Array.from({ length: slotCount }, (_, slot) => slot);
    const blocked = drawInteger(random, 2, 3);
    for (let count = 0; count < blocked; count++) {
      const slot = drawFrom(random, free);
      free = free.filter((other) => other !== slot);
      add(random() < 0.5 ? "BIN" : "BAG", x, zOf(slot));
    }
    // It lies right where everybody wants to run.
    if (random() < 0.5) addSpot("FOOD", x + 0.4, zOf(drawFrom(random, free)));
    if (random() < 0.4) {
      const slot = drawInteger(random, 0, slotCount - 1);
      addSpot("GREASE", x - 3.6, zOf(slot));
    }
  }
  return { rubbish, spots };
}
