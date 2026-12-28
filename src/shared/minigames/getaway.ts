// Fluchtwagen: two vans race for a bridge that is about to go up. One drives,
// and one throws ballast off the back, in front of whoever is behind. With
// three, the last one stands on the bonnet and sweeps it out of the way.

import {
  createPawn,
  round,
  shoveCoolDown,
  stepsPerSecond,
  wayFrom,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawFrom, drawInteger, type Random } from "../random.ts";
import {
  approach,
  drive,
  packKeys,
  placeOn,
  roundVehicle,
  separateVehicles,
  turnTowards,
  unpackKeys,
  type Handling,
  type Hull,
} from "../vehicle.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/**
 * Every number of the rules. Meters and seconds, times in steps. Both drive to
 * the north, away from the camera, so the way they have made is -z.
 */
export const getaway = {
  length: 452,
  halfWidth: 5,
  /** As sine and cosine: so far a van turns aside while it drives on. */
  steering: { aside: 0.34, ahead: 0.94 },
  ballast: {
    /** So many pieces everybody starts with. */
    stock: 8,
    /** So much slower every one of them makes the van. */
    weight: 0.13,
    half: 0.46,
    /** Where it lands, behind the middle of the van and to the side. */
    behind: 2.5,
    aside: 0.95,
    /** It still flies along with the van for a while. */
    speed: 9,
    slowDown: 9,
    /** Barrels also roll to the side. */
    roll: 2.1,
    /** Nobody gets hit by what has already stopped so far behind them. */
    forgotten: 22,
  },
  /** What is left of the speed after a hit, and for how long nobody steers. */
  hit: { speedLeft: 0.6, steps: 15 },
  /** Whatever stands on the road is only in the way once. */
  block: { speedLeft: 0.38, steps: 18 },
  broom: {
    /** In front of the middle of the van. */
    ahead: 2.1,
    reach: 3.5,
    halfWidth: 0.95,
    /** From one side of the van to the other. */
    side: 0.85,
    /** How quickly it gets there, per second. */
    speed: 5,
    coolDown: 13,
  },
  /**
   * Right behind the other van, there is less wind, and more so the further
   * back. That is also where all the ballast lands, and that is the risk.
   */
  slipstream: {
    from: 0.4,
    to: 15,
    least: 2.4,
    perMeter: 0.18,
    most: 4.7,
    halfWidth: 1.95,
  },
  /** How much speed a van loses per second that is faster than it should be. */
  coasting: 0.9,
  /** Between two rows of things on the road. */
  smallestGap: 23,
  largestGap: 31,
  /** After the first van is on the bridge, everybody has seen who won. */
  runOut: 1.2 * stepsPerSecond,
  longest: 52 * stepsPerSecond,
} as const;

const handling: Handling = {
  topSpeed: 13.4,
  reverseSpeed: 0,
  acceleration: 7.5,
  braking: 11,
  turnSpeed: 2.6,
  grip: 34,
};
/** Hit by something, a van slides on and only slowly gets faster again. */
const sliding: Handling = {
  ...handling,
  acceleration: 2,
  braking: 3,
  turnSpeed: 0.7,
  grip: 9,
};

const hull: Hull = {
  circles: [
    { ahead: 1.05, radius: 0.9 },
    { ahead: 0, radius: 0.92 },
    { ahead: -1.05, radius: 0.9 },
  ],
  weight: 1,
};
/** From the middle of a van to its bumper. */
export const vanLength = 1.95;

export type Job = "DRIVER" | "THROWER" | "SWEEPER";
const jobs: readonly Job[] = ["DRIVER", "THROWER", "SWEEPER"];
/** Where everybody is, compared to the middle of the van. */
export const vanPlaces: Readonly<Record<Job, number>> = {
  DRIVER: 0.45,
  THROWER: -1.2,
  SWEEPER: 1.55,
};

export interface GetawayDetails {
  readonly seed: number;
  /** Who does what in both vans, by position and in the order of `Job`. */
  readonly crews: readonly (readonly number[])[];
}

/** Something that already stood on the road. */
export interface Roadblock extends Obstacle {
  readonly id: number;
  readonly kind: "BARRIER" | "CAR";
}

/** Something that somebody has thrown off a van. */
export interface Ballast {
  /** The same as long as it lies on the road. */
  readonly id: number;
  readonly kind: "CRATE" | "BARREL";
  readonly x: number;
  readonly z: number;
  /** For how many steps it has been on its way. */
  readonly age: number;
}

/** What everybody can see of a van. */
export interface VanState {
  readonly stock: number;
  /** From -1 to 1, on which side the broom is. */
  readonly broom: number;
  /** For how many more steps nobody can sweep. */
  readonly sweepCoolDown: number;
}

export function findJob(
  { crews }: GetawayDetails,
  position: number,
): { team: number; job: Job } {
  const team = crews.findIndex((crew) => crew.includes(position));
  const job = jobs[crews[team]?.indexOf(position) ?? -1];
  if (!job) throw new RangeError(`Nobody has the position ${position}`);
  return { team, job };
}

/** How far a van has come. */
export function wayOf({ z }: Pick<Pawn, "z">): number {
  return -z;
}

/** Ballast as numbers: when it was thrown, and where from. */
interface Throw {
  readonly step: number;
  readonly kind: Ballast["kind"];
  /** To which side, from -1 to 1. */
  readonly aim: number;
  readonly x: number;
  readonly z: number;
}

const grid = 0.1;
const columns = Math.round((2 * getaway.halfWidth) / grid) + 1;

function packThrow({ step, kind, aim, x, z }: Throw): [number, number] {
  const column = Math.round((x + getaway.halfWidth) / grid);
  const row = Math.round((wayOf({ z }) + 20) / grid);
  const type = aim + 1 + (kind === "BARREL" ? 3 : 0);
  return [step, type + 6 * (column + columns * row)];
}

function unpackThrow(step: number, packed: number): Throw {
  const type = packed % 6;
  const place = Math.floor(packed / 6);
  return {
    step,
    kind: type >= 3 ? "BARREL" : "CRATE",
    aim: (type % 3) - 1,
    x: round((place % columns) * grid - getaway.halfWidth),
    z: round(20 - Math.floor(place / columns) * grid),
  };
}

/** Where something is that was thrown a while ago. */
function follow(thrown: Throw, step: number): Ballast {
  const { speed, slowDown, roll, half } = getaway.ballast;
  const age = Math.max(0, step - thrown.step);
  const seconds = Math.min(age / stepsPerSecond, speed / slowDown);
  const way = speed * seconds - (slowDown * seconds * seconds) / 2;
  const isBarrel = thrown.kind === "BARREL";
  const limit = getaway.halfWidth - half;
  // It rolls until the curb, and then stays there.
  const rolled = isBarrel ? (thrown.aim * roll * age) / stepsPerSecond : 0;
  const x = Math.min(limit, Math.max(-limit, thrown.x + rolled));
  return {
    id: thrown.step * 2 + (thrown.x > 0 ? 1 : 0),
    kind: thrown.kind,
    x: round(x),
    z: round(thrown.z - way),
    age,
  };
}

/** The road and everything on it. Everything follows from the pawns. */
export class Road {
  readonly details: GetawayDetails;
  readonly blocks: readonly Roadblock[];

  constructor(details: GetawayDetails) {
    this.details = details;
    this.blocks = fillRoad(createRandom(details.seed));
  }

  readVan(pawns: readonly Pawn[], team: number): VanState {
    const [, thrower = -1, sweeper = -1] = this.details.crews[team] ?? [];
    const [, stock = 0] = pawns[thrower]?.ride?.marks ?? [];
    const { ride, shoveCoolDownSteps = 0 } = pawns[sweeper] ?? {};
    return {
      stock,
      broom: ride?.gauges[0] ?? 0,
      sweepCoolDown: shoveCoolDownSteps,
    };
  }

  /** What nobody has driven through yet. */
  readBlocks(pawns: readonly Pawn[]): Roadblock[] {
    const [lead = -1] = this.details.crews[0] ?? [];
    const smashed = pawns[lead]?.ride?.marks[1] ?? 0;
    return this.blocks.filter(({ id }) => !hasBit(smashed, id));
  }

  /** Everything that was thrown and is still in somebody's way. */
  readBallast(pawns: readonly Pawn[], step: number): Ballast[] {
    return this.#readThrows(pawns).flatMap((throws) =>
      throws.map((thrown) => follow(thrown, step)),
    );
  }

  /** By the team that threw it. */
  #readThrows(pawns: readonly Pawn[]): Throw[][] {
    return this.details.crews.map(([, thrower = -1]) => {
      const [, , ...numbers] = pawns[thrower]?.ride?.marks ?? [];
      const throws: Throw[] = [];
      for (let index = 0; index + 1 < numbers.length; index += 2) {
        const [step = 0, packed = 0] = numbers.slice(index, index + 2);
        throws.push(unpackThrow(step, packed));
      }
      return throws;
    });
  }

  readonly move: MovePawns = (pawns, inputs, step) => {
    const { crews } = this.details;
    const { ballast: rules, halfWidth, length } = getaway;
    const keysBefore = (position: number) =>
      unpackKeys(pawns[position]?.ride?.marks[0] ?? noKeys);
    const keysOf = (position: number) =>
      inputs[position] ?? keysBefore(position);
    const before = crews.map(([driver = 0]) => pawns[driver] as Pawn);
    const states = crews.map((_, team) => this.readVan(pawns, team));

    const vans = before.map((van, team) => {
      const keys = keysOf(crews[team]?.[0] ?? 0);
      const { stock } = states[team] as VanState;
      const other = before[1 - team] ?? van;
      return steerVan(van, keys, stock, findHelp(van, other));
    });
    const bounds = {
      fromX: -halfWidth,
      toX: halfWidth,
      fromZ: -length - 60,
      toZ: 20,
    };
    const hulls = vans.map(() => hull);
    separateVehicles(vans, hulls, { bounds }, 0.2);
    const [lead = 0] = crews[0] ?? [];
    let smashed = pawns[lead]?.ride?.marks[1] ?? 0;
    for (const block of this.readBlocks(pawns)) {
      for (const van of vans) {
        if (!isTouching(van, block)) continue;
        // Whoever comes next has a free road.
        smashed = setBit(smashed, block.id);
        if (van.staggerSteps === 0) stun(van, getaway.block);
      }
    }

    // First whatever is new, then what the brooms and the bumpers do to it.
    const throws = this.#readThrows(pawns);
    const stocks = states.map(({ stock }) => stock);
    const coolDowns = crews.map(([, thrower = -1], team) => {
      const pawn = pawns[thrower];
      const left = Math.max(0, (pawn?.shoveCoolDownSteps ?? 0) - 1);
      const keys = keysOf(thrower);
      const isNewPress = keys.jump && !keysBefore(thrower).jump;
      const [van, stock = 0] = [vans[team], stocks[team]];
      if (!isNewPress || left > 0 || stock === 0 || !van) return left;
      stocks[team] = stock - 1;
      throws[team]?.push(throwOff(van, stock, Math.sign(keys.x), step));
      return shoveCoolDown;
    });
    const sweeps = crews.map(([, , sweeper], team) => {
      const { broom, sweepCoolDown } = states[team] as VanState;
      const left = Math.max(0, sweepCoolDown - 1);
      if (sweeper === undefined) return { broom: 0, coolDown: 0 };
      const keys = keysOf(sweeper);
      const next = approach(
        broom,
        Math.sign(keys.x),
        getaway.broom.speed / stepsPerSecond,
      );
      const isNewPress = keys.jump && !keysBefore(sweeper).jump;
      if (!isNewPress || left > 0) return { broom: next, coolDown: left };
      const van = vans[team] as Pawn;
      throws.forEach((thrown, other) => {
        throws[other] = thrown.filter(
          (one) => !isSwept(van, next, follow(one, step)),
        );
      });
      return { broom: next, coolDown: getaway.broom.coolDown };
    });
    const last = Math.max(...vans.map(({ z }) => z));
    const remaining = throws.map((thrown) =>
      thrown.filter((one) => {
        const item = follow(one, step);
        if (item.z > last + rules.forgotten) return false;
        const van = vans.find((candidate) => isHit(candidate, item));
        if (van && van.staggerSteps === 0) stun(van, getaway.hit);
        return van === undefined;
      }),
    );

    const moved = [...pawns];
    crews.forEach((crew, team) => {
      const [van, sweep] = [vans[team], sweeps[team]];
      if (!van || !sweep) return;
      crew.forEach((position, index) => {
        const job = jobs[index] ?? "SWEEPER";
        const keys = packKeys(keysOf(position));
        const thrown = remaining[team]?.flatMap(packThrow) ?? [];
        const ride = {
          DRIVER: {
            gauges: [],
            marks: [keys, ...(position === lead ? [smashed] : [])],
          },
          THROWER: { gauges: [], marks: [keys, stocks[team] ?? 0, ...thrown] },
          SWEEPER: { gauges: [sweep.broom], marks: [keys] },
        }[job];
        const coolDown = {
          DRIVER: 0,
          THROWER: coolDowns[team] ?? 0,
          SWEEPER: sweep.coolDown,
        }[job];
        moved[position] = {
          ...van,
          ...(job === "DRIVER" ? {} : placeOn(van, vanPlaces[job])),
          shoveCoolDownSteps: coolDown,
          ride,
        };
      });
    });
    return moved.map(roundVehicle);
  };
}

const noKeys = packKeys({ x: 0, z: 0, jump: false, shove: false });

/** Whether the other van keeps the wind away here. */
export function isInSlipstream(van: Pawn, other: Pawn): boolean {
  const { from, to, halfWidth } = getaway.slipstream;
  const behind = wayOf(other) - wayOf(van);
  const beside = Math.abs(other.x - van.x);
  return behind > from && behind < to && beside < halfWidth;
}

/** How much faster a van gets that way. */
function findHelp(van: Pawn, other: Pawn): number {
  const { least, perMeter, most } = getaway.slipstream;
  if (!isInSlipstream(van, other)) return 0;
  const behind = wayOf(other) - wayOf(van);
  return Math.min(most, least + behind * perMeter);
}

/** Vans drive by themselves. */
function steerVan(
  van: Pawn,
  keys: Input,
  stock: number,
  /** How much faster the wind lets it drive, see `slipstream`. */
  help: number,
): Pawn {
  const { aside, ahead } = getaway.steering;
  const { ballast, length } = getaway;
  const staggerSteps = Math.max(0, van.staggerSteps - 1);
  const isSliding = staggerSteps > 0;
  const usual = isSliding ? sliding : handling;
  const side = isSliding ? 0 : Math.sign(keys.x);
  // Nobody steers into the wall for long.
  const isAtWall = side * van.x > getaway.halfWidth - 1.25;
  const aim = side === 0 || isAtWall ? [0, -1] : [side * aside, -ahead];
  const turn = turnTowards(van, aim[0] ?? 0, aim[1] ?? -1, usual);
  const topSpeed = usual.topSpeed - stock * ballast.weight + help;
  // On the bridge, everybody brakes.
  const isThere = wayOf(van) > length + 6;
  const isBraking = keys.z > 0 && !isSliding;
  const thrust = isThere ? 0 : isBraking ? 0.45 : 1;
  // Whoever comes out of the slipstream keeps the swing for a moment.
  const braking = thrust === 1 ? getaway.coasting : usual.braking;
  const controls = { thrust, turn };
  const moved = drive(van, controls, { ...usual, topSpeed, braking });
  return { ...moved, staggerSteps };
}

function stun(
  van: Pawn,
  { speedLeft, steps }: { speedLeft: number; steps: number },
): void {
  van.velocityX *= speedLeft;
  van.velocityZ *= speedLeft;
  van.staggerSteps = steps;
}

function throwOff(van: Pawn, stock: number, aim: number, step: number): Throw {
  const { behind, aside, half } = getaway.ballast;
  const place = placeOn(van, -behind);
  const limit = getaway.halfWidth - half;
  const x = Math.min(limit, Math.max(-limit, place.x + aim * aside));
  return {
    step,
    kind: stock % 2 === 0 ? "CRATE" : "BARREL",
    aim,
    x: round(x),
    z: round(place.z),
  };
}

function isTouching(van: Pawn, block: Roadblock): boolean {
  if (Math.abs(van.z - block.z) > 6) return false;
  return hull.circles.some(({ ahead, radius }) => {
    const { x, z } = placeOn(van, ahead);
    return wayFrom(block, x, z).distance < radius;
  });
}

/** One bit for each thing on the road. There are never more than 30. */
function hasBit(bits: number, index: number): boolean {
  return Math.floor(bits / 2 ** index) % 2 === 1;
}

function setBit(bits: number, index: number): number {
  return hasBit(bits, index) ? bits : bits + 2 ** index;
}

function isHit(van: Pawn, { x, z }: Ballast): boolean {
  return hull.circles.some(({ ahead, radius }) => {
    const place = placeOn(van, ahead);
    const [toX, toZ] = [x - place.x, z - place.z];
    const reach = radius + getaway.ballast.half * 0.9;
    return toX * toX + toZ * toZ < reach * reach;
  });
}

function isSwept(van: Pawn, broom: number, { x, z }: Ballast): boolean {
  const { ahead, reach, halfWidth, side } = getaway.broom;
  const place = placeOn(van, ahead);
  const beside = Math.abs(x - (place.x + broom * side));
  const before = place.z - z;
  return (
    before > -0.4 && before < reach && beside < halfWidth + getaway.ballast.half
  );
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

/** Next to each other, and nobody knows who gets which side. */
export function createVans({ seed, crews }: GetawayDetails): Pawn[] {
  const pawns: Pawn[] = [];
  const side = seed % 2 === 0 ? 1 : -1;
  crews.forEach((crew, team) => {
    const van: Pawn = {
      ...createPawn(side * (team === 0 ? -2.4 : 2.4), 0),
      facingX: 0,
      facingZ: -1,
    };
    crew.forEach((position, index) => {
      const job = jobs[index] ?? "SWEEPER";
      const { stock } = getaway.ballast;
      pawns[position] = {
        ...van,
        ...(job === "DRIVER" ? {} : placeOn(van, vanPlaces[job])),
        ride: {
          gauges: job === "SWEEPER" ? [0] : [],
          marks: [
            noKeys,
            ...(job === "THROWER" ? [stock] : []),
            ...(job === "DRIVER" && team === 0 ? [0] : []),
          ],
        },
      };
    });
  });
  return pawns;
}

export function createGetawayRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { road: Road } {
  const details: GetawayDetails = {
    seed: drawInteger(random, 0, 2 ** 31 - 1),
    crews: drawCrews(figureCount, random),
  };
  const road = new Road(details);
  const pawns = createVans(details);
  let ways = [0, 0];
  let endsAt = Infinity;
  let isOver = false;

  return {
    road,
    details,
    pawns,
    step: (before, inputs, step) => {
      const moved = road.move(before, inputs, step);
      if (isOver) return moved;
      // From the moment on in which somebody arrives, nothing changes anymore.
      if (endsAt === Infinity) {
        ways = details.crews.map(([driver = 0]) =>
          wayOf(moved[driver] as Pawn),
        );
        const hasArrived = ways.some(
          (way) => way + vanLength >= getaway.length,
        );
        if (hasArrived) endsAt = step + getaway.runOut;
      }
      isOver = step >= endsAt || step >= getaway.longest;
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank: () => {
      const [left = [], right = []] = details.crews.map((crew) =>
        crew.toSorted((one, other) => one - other),
      );
      const [first = 0, second = 0] = ways;
      if (first === second) return [[...left, ...right]];
      return first > second ? [left, right] : [right, left];
    },
  };
}

/** So wide that a van gets through without scratching the paint. */
const lanes = [-3.6, -1.2, 1.2, 3.6] as const;

function fillRoad(random: Random): Roadblock[] {
  const blocks: Roadblock[] = [];
  const { length, smallestGap, largestGap } = getaway;
  const sizes = {
    BARRIER: { halfWidth: 1.3, halfDepth: 0.3, height: 1 },
    CAR: { halfWidth: 0.95, halfDepth: 1.9, height: 1.4 },
  } as const;
  let way = 30;
  while (way < length - 24) {
    let free: readonly number[] = lanes;
    const count = random() < 0.42 ? 2 : 1;
    for (let block = 0; block < count; block++) {
      const x = drawFrom(random, free);
      free = free.filter((lane) => lane !== x);
      const kind = random() < 0.6 ? "BARRIER" : "CAR";
      blocks.push({
        id: blocks.length,
        kind,
        x: round(x + (random() - 0.5) * 0.5),
        z: round(-way - random() * 2),
        ...sizes[kind],
      });
    }
    way += smallestGap + random() * (largestGap - smallestGap);
  }
  return blocks;
}
