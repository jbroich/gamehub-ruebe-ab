// Rattenrennen: a race on fat sewer rats through a backyard full of rubbish. The
// rats run by themselves, their riders only say when to jump and where to run.

import {
  createPawn,
  round,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawFrom, drawInteger } from "../random.ts";
import {
  approach,
  fall,
  packKeys,
  roundVehicle,
  unpackKeys,
} from "../vehicle.ts";
import {
  backyard,
  countLanes,
  fillBackyard,
  findHalfDepth,
  findLaneZ,
  type Food,
  type Rubbish,
} from "./backyard.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const ratRace = {
  /** From the start to the drain. */
  length: backyard.length,
  /** In meters per second, as all speeds. */
  speed: 6.5,
  acceleration: 14,
  /** Into the next lane. That takes a quarter of a second. */
  sidewaysSpeed: 6.6,
  sidewaysAcceleration: 100,
  /** Whoever still holds the key this close to a lane goes on to the next one. */
  almostThere: 0.3,
  jumpSpeed: 8.6,
  /** A key that was pressed too early waits for so many steps. */
  patience: 8,
  /** Rats hate to be last. So much faster they are for every meter behind. */
  envy: 0.022,
  mostEnvy: 0.3,
  /** Something yellow bursts, and the rat stumbles over what is left of it. */
  stumble: { steps: 12, speedShare: 0.35 },
  /** A bin flies away, but the rat bounces off it. */
  crash: { steps: 24, recoil: 2.5 },
  bite: { reach: 2.1, steps: 10, speedShare: 0.55, coolDown: 60 },
  /** What cheese does to a rat. */
  boost: { steps: 30, factor: 1.35, reach: 0.95 },
  /** After the first one arrived, the others have so much time left. */
  overtime: 4 * stepsPerSecond,
} as const;

/**
 * What of a rat touches something, from its middle. Less than what is drawn: the
 * snout may dip into a sack, but nothing breaks that looked like a clean jump.
 */
export const ratBody = {
  chest: 0.7,
  rump: 0.4,
  halfDepth: 0.42,
  /** A bin is met by the tip of the nose, because it does not give way. */
  nose: 1.05,
  /** Behind that, its side is only pushed out of the way of a bin. */
  tail: 0.6,
} as const;
/** Whoever is only this much too low still gets over something. */
const mercy = 0.15;
/** Whoever only touches the edge of a bin with the shoulder slips past it. */
const slippery = 0.32;
/** Two rats this far apart, along the way, do not touch each other. */
const bodyLength = 1.7;
/** Per step, whoever is in the way of somebody else is pushed so far. */
const mostSqueeze = 0.13;
/** Whoever jumps over another rat does not touch it. */
const clearance = 0.7;

export interface RatRaceDetails {
  readonly seed: number;
  readonly figureCount: number;
  /** What somebody has broken or eaten, and in which step. */
  readonly gone: readonly (readonly [id: number, step: number])[];
}

export interface RatState {
  /** For how many more steps it feels the cheese. */
  readonly boost: number;
  readonly keys: Input;
  /** To which lane it runs. */
  readonly lane: number;
  /** What it broke and ate last, or -1. */
  readonly broken: number;
  readonly eaten: number;
  /** Arrived as first, second and so on, or 0. */
  readonly place: number;
  /** For how many more steps a key waits that was pressed too early. */
  readonly jumpWait: number;
  readonly biteWait: number;
}

export function readRat({ ride }: Pawn): RatState {
  const [boost = 0] = ride?.gauges ?? [];
  const [
    keys = 4,
    lane = 0,
    broken = -1,
    eaten = -1,
    place = 0,
    jumpWait = 0,
    biteWait = 0,
  ] = ride?.marks ?? [];
  return {
    boost,
    keys: unpackKeys(keys),
    lane,
    broken,
    eaten,
    place,
    jumpWait,
    biteWait,
  };
}

function writeRat(pawn: Pawn, state: RatState): Pawn {
  const { boost, keys, lane, broken, eaten, place } = state;
  const { jumpWait, biteWait } = state;
  const marks = [
    packKeys(keys),
    lane,
    broken,
    eaten,
    place,
    jumpWait,
    biteWait,
  ];
  return { ...pawn, ride: { gauges: [boost], marks } };
}

function changeRat(pawn: Pawn, changes: Partial<RatState>): Pawn {
  return writeRat(pawn, { ...readRat(pawn), ...changes });
}

/**
 * What somebody most likely does next. A rat that changes the lane arrives there,
 * but nobody can know whether it goes on to the one after that.
 */
export function guessRider(pawn: Pawn): Input {
  return { ...readRat(pawn).keys, z: 0 };
}

/** The yard and everything in it. The same seed leads to the same one. */
export class Yard {
  readonly laneCount: number;
  readonly halfDepth: number;
  readonly rubbish: readonly Rubbish[];
  readonly food: readonly Food[];
  #gone: ReadonlyMap<number, number> = new Map();

  constructor(seed: number, figureCount: number) {
    this.laneCount = countLanes(figureCount);
    this.halfDepth = findHalfDepth(this.laneCount);
    const { rubbish, food } = fillBackyard(seed, figureCount);
    this.rubbish = rubbish;
    this.food = food;
  }

  /** Has to know what is broken before anybody moves on. */
  update({ gone }: Pick<RatRaceDetails, "gone">): void {
    this.#gone = new Map(gone);
  }

  /** In which step somebody broke or ate it, as far as everybody knows. */
  goneSince(id: number): number | undefined {
    return this.#gone.get(id);
  }

  /**
   * What is still there at the beginning of a step. The rats themselves know what
   * they broke last, so whoever runs right behind them does not have to wait for
   * news from the server.
   */
  findRest<Kind extends Rubbish | Food>(
    things: readonly Kind[],
    pawns: readonly Pawn[],
    step: number,
  ): Kind[] {
    const latest = pawns.flatMap((pawn) => {
      const { broken, eaten } = readRat(pawn);
      return [broken, eaten];
    });
    return things.filter(
      ({ id }) =>
        !latest.includes(id) && (this.#gone.get(id) ?? Infinity) >= step,
    );
  }

  laneZ(lane: number): number {
    return findLaneZ(lane, this.laneCount);
  }

  /** Moves all rats by one step. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    const places = pawns.map(({ x }) => x);
    const first = Math.max(...places);
    const last = Math.min(...places);
    const isNear = ({ x }: { readonly x: number }) =>
      x > last - 3 && x < first + 3;
    const rubbish = this.findRest(this.rubbish.filter(isNear), pawns, step);
    const food = this.findRest(this.food.filter(isNear), pawns, step);
    const moved = pawns.map((pawn, position) =>
      this.#run(this.#listen(pawn, inputs[position]), first),
    );
    bite(moved);
    this.#squeeze(moved);
    return arrive(
      moved.map((pawn) => this.#eat(this.#meet(pawn, rubbish), food)),
    ).map(roundVehicle);
  };

  /** Turns the keys into wishes. Without any news, everybody keeps theirs. */
  #listen(pawn: Pawn, input: Input | undefined): Pawn {
    const before = readRat(pawn);
    let { keys, lane } = before;
    let jumpWait = Math.max(0, before.jumpWait - 1);
    let biteWait = Math.max(0, before.biteWait - 1);
    const isAlmostThere =
      Math.abs(this.laneZ(lane) - pawn.z) < ratRace.almostThere;
    // A press must not be lost because it was a bit late.
    const wishes = input ? [...(input.missed ?? []), input] : [];
    for (const wish of wishes) {
      const side = Math.sign(wish.z);
      if (side !== Math.sign(keys.z)) lane += side;
      if (wish.jump && !keys.jump) jumpWait = ratRace.patience;
      if (wish.shove && !keys.shove) biteWait = ratRace.patience;
      keys = wish;
    }
    const isHeld = Math.sign(keys.z) === Math.sign(before.keys.z);
    if (isHeld && isAlmostThere) lane += Math.sign(keys.z);
    lane = Math.min(this.laneCount - 1, Math.max(0, lane));
    return writeRat(pawn, { ...before, keys, lane, jumpWait, biteWait });
  }

  #run(pawn: Pawn, first: number): Pawn {
    const rat = readRat(pawn);
    const staggerSteps = Math.max(0, pawn.staggerSteps - 1);
    const next: Pawn = {
      ...pawn,
      staggerSteps,
      shoveCoolDownSteps: Math.max(0, pawn.shoveCoolDownSteps - 1),
    };
    if (staggerSteps === 0) delete next.shovedBy;

    const { sidewaysSpeed, sidewaysAcceleration } = ratRace;
    // Whoever stumbles changes the lane as soon as the feet are sorted again.
    const missing = staggerSteps > 0 ? 0 : this.laneZ(rat.lane) - pawn.z;
    const aside = Math.max(
      -sidewaysSpeed,
      Math.min(sidewaysSpeed, missing * 14),
    );
    next.velocityZ = approach(
      pawn.velocityZ,
      aside,
      sidewaysAcceleration / stepsPerSecond,
    );
    next.velocityX = approach(
      pawn.velocityX,
      this.#findSpeed(next, rat, first),
      ratRace.acceleration / stepsPerSecond,
    );
    next.x += next.velocityX / stepsPerSecond;
    next.z += next.velocityZ / stepsPerSecond;
    // Only a bit, because it mostly runs ahead.
    const turn = 0.09 * next.velocityZ;
    const length = Math.sqrt(1 + turn * turn);
    next.facingX = 1 / length;
    next.facingZ = turn / length;

    const mayJump =
      pawn.velocityY === 0 && staggerSteps === 0 && rat.place === 0;
    const isJumping = rat.jumpWait > 0 && mayJump;
    if (isJumping) next.velocityY = ratRace.jumpSpeed;
    return writeRat(fall(next, 0), {
      ...rat,
      boost: Math.max(0, rat.boost - 1),
      jumpWait: isJumping ? 0 : rat.jumpWait,
    });
  }

  #findSpeed(
    { x, staggerSteps, shovedBy }: Pawn,
    { place, boost }: RatState,
    first: number,
  ): number {
    const { speed, envy, mostEnvy, stumble, bite } = ratRace;
    if (place > 0) {
      // Everybody gets a place to stop at, so that nobody is in the way.
      const stop = ratRace.length + 12 - 1.8 * place;
      return speed * Math.min(1, Math.max(0, (stop - x) / 3));
    }
    if (staggerSteps > 0) {
      const { speedShare } = shovedBy === undefined ? stumble : bite;
      return speed * speedShare;
    }
    const haste = 1 + Math.min(mostEnvy, (first - x) * envy);
    return speed * haste * (boost > 0 ? ratRace.boost.factor : 1);
  }

  /** Two fit into one lane, but not into the same place. Nobody is stopped. */
  #squeeze(moved: Pawn[]): void {
    const width = 2 * ratBody.halfDepth;
    moved.forEach((one, index) => {
      for (const other of moved.slice(index + 1)) {
        const along = Math.abs(one.x - other.x);
        if (along > bodyLength || Math.abs(one.y - other.y) > clearance) {
          continue;
        }
        const missing = other.z - one.z;
        // From the nose on, they part bit by bit.
        const share = Math.min(1, (bodyLength - along) / 0.5);
        const overlap = width * share - Math.abs(missing);
        if (overlap <= 0) continue;
        const side = missing < 0 ? -1 : 1;
        const push = side * Math.min(mostSqueeze, overlap / 2);
        one.z -= push;
        other.z += push;
      }
    });
    const edge = this.halfDepth - ratBody.halfDepth;
    for (const pawn of moved) {
      pawn.z = Math.min(edge, Math.max(-edge, pawn.z));
    }
  }

  /** Lets a rat run into whatever is in its way. */
  #meet(pawn: Pawn, rubbish: readonly Rubbish[]): Pawn {
    let next = pawn;
    for (const thing of rubbish) {
      const depth = Math.abs(thing.z - next.z);
      const front = thing.x - thing.halfWidth;
      const back = thing.x + thing.halfWidth;
      if (thing.kind !== "BIN") {
        const isTouching =
          next.x + ratBody.chest > front && next.x - ratBody.rump < back;
        const isLow = next.y < thing.height - mercy;
        if (isTouching && isLow && depth < thing.halfDepth) {
          next = stumble(next, thing);
        }
        continue;
      }
      const deep = next.x + ratBody.nose - front;
      if (deep <= 0 || next.x - ratBody.tail > back) continue;
      const missing = thing.halfDepth + ratBody.halfDepth - depth;
      if (missing <= 0) continue;
      // Only whoever has just arrived there can hit it with the nose.
      const isAhead = deep < 0.6 && missing > slippery;
      next = isAhead ? crash(next, thing) : slip(next, thing, missing);
    }
    return next;
  }

  #eat(pawn: Pawn, food: readonly Food[]): Pawn {
    const { reach, steps } = ratRace.boost;
    // Nobody eats while flying over it, or upside down.
    if (pawn.y > 0.5 || pawn.staggerSteps > 0) return pawn;
    const meal = food.find(
      ({ x, z }) =>
        Math.abs(x - pawn.x - 0.4) < reach && Math.abs(z - pawn.z) < reach,
    );
    return meal ? changeRat(pawn, { eaten: meal.id, boost: steps }) : pawn;
  }
}

function stumble(pawn: Pawn, { id }: Rubbish): Pawn {
  const { steps, speedShare } = ratRace.stumble;
  const { shovedBy: _, ...others } = pawn;
  return changeRat(
    {
      ...others,
      velocityX: pawn.velocityX * speedShare,
      staggerSteps: Math.max(pawn.staggerSteps, steps),
    },
    { broken: id, boost: 0 },
  );
}

function crash(pawn: Pawn, { id, x, halfWidth }: Rubbish): Pawn {
  const { steps, recoil } = ratRace.crash;
  const { shovedBy: _, ...others } = pawn;
  return changeRat(
    {
      ...others,
      x: x - halfWidth - ratBody.nose,
      velocityX: -recoil,
      staggerSteps: steps,
    },
    { broken: id, boost: 0 },
  );
}

/** Along the side of a bin, which costs nothing. */
function slip(pawn: Pawn, { z }: Rubbish, missing: number): Pawn {
  const side = pawn.z < z ? -1 : 1;
  const way = Math.min(missing, 2 * mostSqueeze);
  const isTowards = pawn.velocityZ * side < 0;
  return {
    ...pawn,
    z: pawn.z + side * way,
    velocityZ: isTowards ? 0 : pawn.velocityZ,
  };
}

/**
 * Side by side, each in a lane. The seed decides who gets which one.
 * @param startX Where they begin. An example does that close to the drain.
 */
export function createRats(
  seed: number,
  figureCount: number,
  startX = 0,
): Pawn[] {
  const random = createRandom(seed + 1);
  const laneCount = countLanes(figureCount);
  let lanes = Array.from({ length: laneCount }, (_, lane) => lane);
  return Array.from({ length: figureCount }, () => {
    const lane = drawFrom(random, lanes);
    lanes = lanes.filter((other) => other !== lane);
    const rat = createPawn(startX, round(findLaneZ(lane, laneCount)));
    return changeRat({ ...rat, facingX: 1, facingZ: 0 }, { lane });
  });
}

export function createRatRaceRules(
  { figureCount, random }: MinigameStart,
  startX = 0,
): MinigameRules & { yard: Yard } {
  const seed = drawInteger(random, 0, 2 ** 31 - 1);
  const yard = new Yard(seed, figureCount);
  let details: RatRaceDetails = { seed, figureCount, gone: [] };
  const start = createRats(seed, figureCount, startX);
  let latest: readonly Pawn[] = start;
  let endsAt = Infinity;
  let isOver = false;

  return {
    yard,
    get details() {
      return details;
    },
    pawns: start,
    step: (pawns, inputs, step) => {
      const moved = yard.move(pawns, inputs, step);
      const news = moved.flatMap((pawn) => {
        const { broken, eaten } = readRat(pawn);
        return [broken, eaten].filter(
          (id) => id >= 0 && yard.goneSince(id) === undefined,
        );
      });
      if (news.length > 0) {
        const fresh = [...new Set(news)].map((id) => [id, step] as const);
        details = { ...details, gone: [...details.gone, ...fresh] };
        yard.update(details);
      }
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
    return changeRat(pawn, { place: known + faster.length + 1, boost: 0 });
  });
}

/** Whoever presses the key lets the own rat bite the closest one. */
function bite(moved: Pawn[]): void {
  const { reach, steps, speedShare, coolDown } = ratRace.bite;
  const bitten = new Map<number, number>();
  moved.forEach((pawn, position) => {
    const { biteWait, place } = readRat(pawn);
    const canBite =
      biteWait > 0 &&
      pawn.shoveCoolDownSteps === 0 &&
      pawn.staggerSteps === 0 &&
      place === 0;
    if (!canBite) return;
    const [victim] = moved
      .map((other, index) => ({ other, index, ...findWay(pawn, other) }))
      .filter(
        ({ other, index, distance, x }) =>
          index !== position &&
          distance < reach &&
          // Nobody bites backwards, or what flies above.
          x > -0.6 &&
          Math.abs(other.y - pawn.y) < clearance &&
          other.staggerSteps === 0 &&
          readRat(other).place === 0,
      )
      .toSorted((one, other) => one.distance - other.distance);
    if (!victim) return;
    moved[position] = changeRat(
      { ...pawn, shoveCoolDownSteps: coolDown },
      { biteWait: 0 },
    );
    bitten.set(victim.index, position);
  });
  // Only now, so that two can bite each other.
  for (const [position, shovedBy] of bitten) {
    const pawn = moved[position];
    if (!pawn) continue;
    const velocityX = pawn.velocityX * speedShare;
    moved[position] = changeRat(
      { ...pawn, velocityX, staggerSteps: steps, shovedBy },
      { boost: 0 },
    );
  }
}

function findWay(from: Pawn, to: Pawn): { x: number; distance: number } {
  const [x, z] = [to.x - from.x, to.z - from.z];
  return { x, distance: Math.sqrt(x * x + z * z) };
}
