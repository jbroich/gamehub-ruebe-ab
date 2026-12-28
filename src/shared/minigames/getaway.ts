// Fluchtwagen: two vans flee side by side, and the customs are right behind them.
// One drives in front of a car, the others roll a barrel in front of its wheels.
// Every hit is a point.

import {
  createPawn,
  round,
  stepsPerSecond,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawFrom, drawInteger, type Random } from "../random.ts";
import { approach, packKeys, roundVehicle, unpackKeys } from "../vehicle.ts";
import { findGrowth } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/**
 * Every number of the rules. Meters and seconds, times in steps. The vans stay
 * where they are and the road moves, so everything is compared to them. They
 * look to the north, and whoever chases them comes from the south.
 */
export const getaway = {
  duration: 40 * stepsPerSecond,
  /** How fast the road goes by. Only for the looks. */
  roadSpeed: 13,
  /** From the middle of the road to the curb, with four figures. */
  halfWidth: 5,
  van: { speed: 7.2, acceleration: 34, halfWidth: 0.9, halfLength: 1.9 },
  barrel: {
    /** Where it leaves the van, behind its middle. */
    from: 2.3,
    speed: 11,
    radius: 0.42,
    /**
     * Until the next one is in somebody's hands. After a hit it is there at
     * once, so nobody gets far by throwing without looking.
     */
    coolDown: 66,
    afterHit: 8,
    /** Nobody is that far behind. */
    to: 15,
  },
  chaser: {
    halfWidth: { CAR: 0.95, TRUCK: 1.25 },
    halfLength: { CAR: 1.9, TRUCK: 2.6 },
    /** How many barrels it takes. */
    strength: { CAR: 1, TRUCK: 3 },
    /** For whoever throws the last one of them. It is written on the front. */
    worth: { CAR: 1, TRUCK: 5 },
    /** So far behind the vans it stays at first. */
    follows: 5.7,
    entersFrom: 17,
    enterSteps: 30,
    /** It warns everybody, and then it rams whoever is in front of it. */
    warnSteps: 24,
    attackSpeed: 17,
    /** They weave, in meters and radians per second. */
    sway: 1.05,
    swaySpeed: 2.1,
  },
  /** So long nobody drives or throws who has been rammed. */
  ramSteps: 24,
  /** A barrel hits a bit more than what it touches, a bumper a bit less. */
  generosity: { barrel: 1.15, ram: 0.88 },
} as const;

export type Job = "DRIVER" | "THROWER";

/** Where the throwers stand on the back, to the side and by their number. */
const throwerPlaces: Readonly<Record<number, readonly number[]>> = {
  1: [0],
  2: [-0.5, 0.5],
};
/** Behind the middle of the van. */
export const throwerZ = 1.2;

export interface GetawayDetails {
  readonly seed: number;
  /** Who is in both vans, by position. The first one drives. */
  readonly crews: readonly (readonly number[])[];
  /** Only in the example, everybody knows in advance who comes. */
  readonly plans?: readonly Plan[];
}

/** One car of the customs, and what it is up to. */
export interface Plan {
  readonly id: number;
  readonly kind: "CAR" | "TRUCK";
  readonly x: number;
  readonly entersAt: number;
  /** From then on it flashes its lights, see `warnSteps`. */
  readonly warnsAt: number;
}

export interface Chaser extends Plan {
  readonly z: number;
  /** How many barrels have hit it. */
  readonly hits: number;
  readonly isWarning: boolean;
}

export interface Barrel {
  /** The same as long as it rolls. */
  readonly id: number;
  readonly x: number;
  readonly z: number;
}

/** A hit that everybody may still want to see. */
export interface Hit {
  readonly chaser: Plan;
  readonly step: number;
  /** Who threw the barrel. */
  readonly position: number;
  readonly place: { readonly x: number; readonly z: number };
}

const noKeys = packKeys({ x: 0, z: 0, jump: false, shove: false });
/** So long hits are remembered. */
const memorySteps = 45;
/** Two bits for each chaser, and so many of them fit into one number. */
const perNumber = 24;
/** Where the hits begin among the marks of the first driver. */
const hitsFrom = 5;

export function findJob(
  { crews }: GetawayDetails,
  position: number,
): { team: number; job: Job; seat: number } {
  const team = crews.findIndex((crew) => crew.includes(position));
  const seat = crews[team]?.indexOf(position) ?? -1;
  if (seat < 0) throw new RangeError(`Nobody has the position ${position}`);
  return { team, job: seat === 0 ? "DRIVER" : "THROWER", seat };
}

/** How far to the side somebody of this seat stands, in a crew of that size. */
export function sideOfSeat(seat: number, crewSize: number): number {
  return throwerPlaces[crewSize - 1]?.[seat - 1] ?? 0;
}

/** The road and everybody on it. Everything follows from the pawns. */
export class Road {
  readonly details: GetawayDetails;
  readonly plans: readonly Plan[];
  readonly halfWidth: number;

  constructor(details: GetawayDetails) {
    this.details = details;
    const figureCount = details.crews.flat().length;
    this.halfWidth = round(getaway.halfWidth * findGrowth(figureCount).width);
    const random = createRandom(details.seed);
    this.plans =
      details.plans ?? planChasers(random, this.halfWidth, figureCount > 4);
  }

  vanOf(pawns: readonly Pawn[], team: number): Pawn | undefined {
    return pawns[this.details.crews[team]?.[0] ?? -1];
  }

  /** How many hits a team has, and when it had the last one. */
  readScore(pawns: readonly Pawn[], team: number) {
    const [, score = 0, scoredAt = 0] =
      this.vanOf(pawns, team)?.ride?.marks ?? [];
    return { score, scoredAt };
  }

  /** Whoever is ahead, or who was there first if both have the same. */
  findLeader(pawns: readonly Pawn[]): number | undefined {
    const [first, second] = [0, 1].map((team) => this.readScore(pawns, team));
    if (!first || !second) return undefined;
    if (first.score !== second.score) return first.score > second.score ? 0 : 1;
    if (first.scoredAt === second.scoredAt) return undefined;
    return first.scoredAt < second.scoredAt ? 0 : 1;
  }

  /** Everybody of the customs who is still in the game in this step. */
  readChasers(pawns: readonly Pawn[], step: number): Chaser[] {
    const hits = this.#readHitCounts(pawns);
    return this.plans.flatMap((plan) => {
      const count = hits[plan.id] ?? 0;
      if (count >= getaway.chaser.strength[plan.kind]) return [];
      const place = placeChaser(plan, step);
      return place ? [{ ...plan, ...place, hits: count }] : [];
    });
  }

  /** Whether somebody was hit often enough to fly off the road. */
  isGone(pawns: readonly Pawn[], { id, kind }: Plan): boolean {
    const count = this.#readHitCounts(pawns)[id] ?? 0;
    return count >= getaway.chaser.strength[kind];
  }

  readBarrels(pawns: readonly Pawn[], step: number): Barrel[] {
    return this.details.crews.flatMap(([, ...throwers]) =>
      throwers.flatMap((position) =>
        readThrows(pawns[position]).map((thrown) =>
          placeBarrel(thrown, position, step),
        ),
      ),
    );
  }

  /** What was hit a moment ago. */
  readHits(pawns: readonly Pawn[]): Hit[] {
    const numbers = this.vanOf(pawns, 0)?.ride?.marks.slice(hitsFrom) ?? [];
    const hits: Hit[] = [];
    for (let index = 0; index + 2 < numbers.length; index += 3) {
      const [id = 0, step = 0, position = 0] = numbers.slice(index, index + 3);
      const chaser = this.plans[id];
      const place = chaser && placeChaser(chaser, step);
      if (chaser && place) hits.push({ chaser, step, position, place });
    }
    return hits;
  }

  #readHitCounts(pawns: readonly Pawn[]): number[] {
    const [, , , ...packed] = this.vanOf(pawns, 0)?.ride?.marks ?? [];
    return this.plans.map(({ id }) => {
      const bits = packed[id < perNumber ? 0 : 1] ?? 0;
      return Math.floor(bits / 4 ** (id % perNumber)) % 4;
    });
  }

  readonly move: MovePawns = (pawns, inputs, step) => {
    const { crews } = this.details;
    const { strength } = getaway.chaser;
    const keysBefore = (position: number) =>
      unpackKeys(pawns[position]?.ride?.marks[0] ?? noKeys);
    const keysOf = (position: number) =>
      inputs[position] ?? keysBefore(position);

    const vans = crews.map(([driver = -1], team) =>
      steer(this.vanOf(pawns, team) as Pawn, keysOf(driver).x, this.halfWidth),
    );
    keepApart(vans, this.halfWidth);
    const chasers = this.readChasers(pawns, step);
    for (const van of vans) {
      const isRammed = chasers.some((chaser) => isRamming(chaser, van, step));
      if (isRammed && van.staggerSteps === 0) {
        van.staggerSteps = getaway.ramSteps;
      }
    }

    // First everybody throws, and then it turns out whose barrels hit.
    const throwers = crews.flatMap((crew, team) =>
      crew.slice(1).map((position, index) => {
        const van = vans[team] as Pawn;
        const pawn = pawns[position] as Pawn;
        const x = round(van.x + sideOfSeat(index + 1, crew.length));
        const keys = keysOf(position);
        const throws = readThrows(pawn);
        let coolDown = Math.max(0, pawn.shoveCoolDownSteps - 1);
        const isNewPress = keys.jump && !keysBefore(position).jump;
        if (isNewPress && coolDown === 0 && van.staggerSteps === 0) {
          throws.push({ step, x });
          coolDown = getaway.barrel.coolDown;
        }
        return { position, team, van, x, keys, throws, coolDown };
      }),
    );
    const counts = this.#readHitCounts(pawns);
    const scores = crews.map((_, team) => this.readScore(pawns, team));
    const news: number[] = [];
    const touches = throwers
      .flatMap((thrower) =>
        thrower.throws.flatMap((thrown) => {
          const barrel = placeBarrel(thrown, thrower.position, step);
          const chaser = chasers.find((one) => isHit(one, barrel));
          const beside = Math.abs(barrel.x - (chaser?.x ?? 0));
          return chaser ? [{ thrower, thrown, chaser, beside }] : [];
        }),
      )
      // Whoever aimed better gets it.
      .toSorted((one, other) => one.beside - other.beside);
    for (const { thrower, thrown, chaser } of touches) {
      const count = counts[chaser.id] ?? 0;
      if (count >= strength[chaser.kind]) continue;
      counts[chaser.id] = count + 1;
      const { team, position, throws } = thrower;
      const isLast = count + 1 === strength[chaser.kind];
      if (isLast) {
        const score =
          (scores[team]?.score ?? 0) + getaway.chaser.worth[chaser.kind];
        scores[team] = { score, scoredAt: step };
      }
      news.push(chaser.id, step, position);
      throws.splice(throws.indexOf(thrown), 1);
      thrower.coolDown = Math.min(thrower.coolDown, getaway.barrel.afterHit);
    }

    const moved = [...pawns];
    for (const { position, van, x, keys, throws, coolDown } of throwers) {
      const rolling = throws.filter(
        (thrown) => placeBarrel(thrown, position, step).z < getaway.barrel.to,
      );
      const marks = [packKeys(keys), ...rolling.flatMap(packThrow)];
      moved[position] = {
        ...van,
        x,
        z: throwerZ,
        shoveCoolDownSteps: coolDown,
        ride: { gauges: [], marks },
      };
    }
    crews.forEach(([driver = 0], team) => {
      const { score = 0, scoredAt = 0 } = scores[team] ?? {};
      const marks = [packKeys(keysOf(driver)), score, scoredAt];
      if (team === 0) {
        const old = this.vanOf(pawns, 0)?.ride?.marks.slice(hitsFrom) ?? [];
        const isFresh = (_: number, index: number) =>
          (old[index - (index % 3) + 1] ?? 0) > step - memorySteps;
        marks.push(...packCounts(counts), ...old.filter(isFresh), ...news);
      }
      moved[driver] = { ...(vans[team] as Pawn), ride: { gauges: [], marks } };
    });
    return moved.map(roundVehicle);
  };
}

function packCounts(counts: readonly number[]): [number, number] {
  const pack = (some: readonly number[]) =>
    some.reduce((sum, count, index) => sum + count * 4 ** index, 0);
  return [pack(counts.slice(0, perNumber)), pack(counts.slice(perNumber))];
}

interface Throw {
  readonly step: number;
  readonly x: number;
}

/** Marks are never negative. */
const shiftX = 20;

function packThrow({ step, x }: Throw): [number, number] {
  return [step, Math.round((x + shiftX) * 100)];
}

function readThrows(pawn: Pawn | undefined): Throw[] {
  const [, ...numbers] = pawn?.ride?.marks ?? [];
  const throws: Throw[] = [];
  for (let index = 0; index + 1 < numbers.length; index += 2) {
    const [step = 0, x = 0] = numbers.slice(index, index + 2);
    throws.push({ step, x: round(x / 100 - shiftX) });
  }
  return throws;
}

function placeBarrel(thrown: Throw, position: number, step: number): Barrel {
  const { from, speed } = getaway.barrel;
  const seconds = Math.max(0, step - thrown.step) / stepsPerSecond;
  const id = thrown.step * 8 + position;
  return { id, x: thrown.x, z: from + speed * seconds };
}

/** Where a chaser is, or nothing if it is not here yet or long gone. */
export function placeChaser(
  { x, entersAt, warnsAt }: Plan,
  step: number,
): { x: number; z: number; isWarning: boolean } | undefined {
  const { follows, entersFrom, enterSteps, warnSteps, attackSpeed } =
    getaway.chaser;
  const { sway, swaySpeed } = getaway.chaser;
  const age = step - entersAt;
  if (age < 0) return undefined;
  const missing = Math.max(0, 1 - age / enterSteps);
  const attack = Math.max(0, step - warnsAt - warnSteps) / stepsPerSecond;
  const z = follows + (entersFrom - follows) * missing * missing;
  // All of them weave together, so nobody ever drives into anybody else. Once
  // one warns, it gets back into its lane, so everybody knows where to.
  const calm = Math.min(1, Math.max(0, (step - warnsAt) / warnSteps));
  const weave = sway * Math.sin((step / stepsPerSecond) * swaySpeed);
  const place = {
    x: x + weave * (1 - calm),
    z: z - attackSpeed * attack,
    isWarning: step >= warnsAt,
  };
  return place.z > -60 ? place : undefined;
}

function isHit({ x, z, kind }: Chaser, barrel: Barrel): boolean {
  const { chaser, generosity } = getaway;
  const { radius } = getaway.barrel;
  const reach = (chaser.halfWidth[kind] + radius) * generosity.barrel;
  return (
    // Whoever is already next to the vans has got away.
    z > getaway.van.halfLength &&
    Math.abs(barrel.x - x) < reach &&
    Math.abs(barrel.z - z) < chaser.halfLength[kind] + radius
  );
}

function isRamming(
  { x, z, kind, warnsAt }: Chaser,
  van: Pawn,
  step: number,
): boolean {
  const { chaser, van: size, generosity } = getaway;
  if (step < warnsAt + chaser.warnSteps) return false;
  const wide = (chaser.halfWidth[kind] + size.halfWidth) * generosity.ram;
  const long = (chaser.halfLength[kind] + size.halfLength) * generosity.ram;
  return Math.abs(van.x - x) < wide && Math.abs(z) < long;
}

/** Vans drive by themselves, so all there is to do is to the side. */
function steer(van: Pawn, key: number, halfWidth: number): Pawn {
  const { speed, acceleration } = getaway.van;
  const staggerSteps = Math.max(0, van.staggerSteps - 1);
  const goal = staggerSteps > 0 ? 0 : Math.sign(key) * speed;
  const change = acceleration / stepsPerSecond;
  const velocityX = approach(van.velocityX, goal, change);
  const limit = halfWidth - getaway.van.halfWidth - 0.15;
  const x = van.x + velocityX / stepsPerSecond;
  const isAtCurb = Math.abs(x) > limit;
  const slant = velocityX * 0.035;
  return {
    ...van,
    x: isAtCurb ? Math.sign(x) * limit : x,
    velocityX: isAtCurb ? 0 : velocityX,
    facingX: slant,
    facingZ: -Math.sqrt(1 - slant * slant),
    staggerSteps,
  };
}

/** Whoever pushes harder gets the place. */
function keepApart(vans: readonly Pawn[], halfWidth: number): void {
  const [left, right] = vans.toSorted((one, other) => one.x - other.x);
  if (!left || !right) return;
  const width = 2 * getaway.van.halfWidth + 0.12;
  const overlap = width - (right.x - left.x);
  if (overlap <= 0) return;
  const limit = halfWidth - getaway.van.halfWidth - 0.15;
  const speed = (left.velocityX + right.velocityX) / 2;
  left.x = Math.max(-limit, left.x - overlap / 2);
  right.x = Math.min(limit, Math.max(right.x, left.x + width));
  left.x = Math.min(left.x, right.x - width);
  left.velocityX = Math.min(left.velocityX, speed);
  right.velocityX = Math.max(right.velocityX, speed);
}

/** Where both vans begin, away from the middle. */
const startX = 2.4;

/** The customs have a plan. Nobody else knows it. */
function planChasers(
  random: Random,
  halfWidth: number,
  isLarge: boolean,
): Plan[] {
  const { sway, halfWidth: sizes } = getaway.chaser;
  const outer = halfWidth - sizes.TRUCK - sway;
  const count = 11;
  const lanes = Array.from(
    { length: count },
    (_, index) => -outer + (2 * outer * index) / (count - 1),
  );
  const plans: Plan[] = [];
  const add = (
    kind: Plan["kind"],
    x: number,
    entersAt: number,
    patience: number,
  ) => {
    const warnsAt = entersAt + patience;
    plans.push({ id: plans.length, kind, x: round(x), entersAt, warnsAt });
  };
  // At first, there is one right behind everybody.
  for (const side of [-1, 1]) add("CAR", side * startX, 6, 150);
  const trucks = (isLarge ? [14, 31, 33] : [15, 31.5, 34]).map(
    (second) => second * stepsPerSecond,
  );
  const pause = isLarge ? 38 : 50;
  let step = 75;
  while (step < getaway.duration - 60 && plans.length < 2 * perNumber) {
    const kind = step >= (trucks[0] ?? Infinity) ? "TRUCK" : "CAR";
    // Before the bridge, they send everybody they have.
    const isFinale = step > getaway.duration * 0.68;
    // Nobody drives where somebody else already is, or may weave to.
    const free = lanes.filter((lane) =>
      plans.every(
        (other) =>
          other.warnsAt + 40 < step ||
          Math.abs(other.x - lane) >
            sizes[kind] + sizes[other.kind] + sway + 0.05,
      ),
    );
    if (free.length > 0) {
      const [least, longest] = isFinale ? [42, 75] : [55, 105];
      const patience =
        kind === "TRUCK" ? 170 : drawInteger(random, least, longest);
      add(kind, drawFrom(random, free), step, patience);
      if (kind === "TRUCK") trucks.shift();
    }
    const usual = isFinale ? pause * 0.34 : pause;
    step += Math.round(usual * (0.75 + 0.5 * random()));
  }
  return plans;
}

function drawCrews(figureCount: number, random: Random): number[][] {
  const size = figureCount / 2;
  return [0, 1].map((team) => {
    const first = drawInteger(random, 0, size - 1);
    return Array.from(
      { length: size },
      (_, index) => ((index + first) % size) + team * size,
    );
  });
}

export function createVans({ crews }: GetawayDetails): Pawn[] {
  const pawns: Pawn[] = [];
  crews.forEach((crew, team) => {
    const van: Pawn = {
      ...createPawn((team === 0 ? -1 : 1) * startX, 0),
      facingX: 0,
      facingZ: -1,
    };
    crew.forEach((position, seat) => {
      const marks =
        seat > 0 ? [noKeys] : [noKeys, 0, 0, ...(team === 0 ? [0, 0] : [])];
      const place =
        seat > 0
          ? { x: van.x + sideOfSeat(seat, crew.length), z: throwerZ }
          : {};
      pawns[position] = { ...van, ...place, ride: { gauges: [], marks } };
    });
  });
  return pawns;
}

export function createGetawayRules(
  { figureCount, random }: MinigameStart,
  plans?: readonly Plan[],
): MinigameRules & { road: Road } {
  const details: GetawayDetails = {
    seed: drawInteger(random, 0, 2 ** 31 - 1),
    crews: drawCrews(figureCount, random),
    ...(plans && { plans }),
  };
  const road = new Road(details);
  const pawns = createVans(details);
  let latest: readonly Pawn[] = pawns;
  let isOver = false;

  return {
    road,
    details,
    pawns,
    step: (before, inputs, step) => {
      const moved = road.move(before, inputs, step);
      if (isOver) return moved;
      latest = moved;
      isOver = step >= getaway.duration;
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank: () => {
      const [left = [], right = []] = details.crews.map((crew) =>
        crew.toSorted((one, other) => one - other),
      );
      const leader = road.findLeader(latest);
      if (leader === undefined) return [[...left, ...right]];
      return leader === 0 ? [left, right] : [right, left];
    },
  };
}
