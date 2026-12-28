// Staplerfahrer: two teams steal each other's crates. Each of them shares one
// forklift, one drives and one works the fork. With three, the last one runs
// around on foot and shoves crates off the fork of the others.

import {
  bodyRadius,
  createPawn,
  idle,
  movePawns,
  round,
  shoveCoolDown,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { drawInteger, type Random } from "../random.ts";
import {
  approach,
  drive,
  packKeys,
  placeOn,
  roundVehicle,
  separateVehicles,
  speedsOf,
  turnTowards,
  unpackKeys,
  type Handling,
  type Hull,
} from "../vehicle.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters. */
export const forklift = {
  halfWidth: 8.6,
  halfDepth: 4.7,
  /** Whatever lies further out than this belongs to the team of this side. */
  zoneX: 4,
  duration: 40 * stepsPerSecond,
  /** In a tie, the next crate that changes sides decides, but not forever. */
  overtime: 12 * stepsPerSecond,
  crate: { half: 0.46, height: 0.86 },
  /** An odd number, so that there is always somebody who has more. */
  crateCount: 11,
  /** So many crates fit on top of each other. */
  levels: 2,
  fork: {
    top: 1.75,
    /** In meters per second. */
    speed: 1.9,
    /** How far in front of the middle a crate hangs. */
    ahead: 1.62,
    /** A crate is lifted if its middle is that close to where it would hang. */
    reach: 0.62,
    /** The gap below a crate, into which the fork fits. */
    pocket: 0.42,
    /** With the crate any lower, it scrapes over the ground. */
    scraping: 0.22,
    scrapingSpeed: 0.42,
  },
  /** Whoever is hit harder than this loses the crate. */
  crashSpeed: 2.1,
  guard: {
    /** From this distance, a shove gets a crate off the fork. */
    reach: 1.55,
    highest: 1.15,
    /** Faster than this, a forklift knocks everybody over. */
    knockSpeed: 1.7,
    knock: 7,
    staggerSteps: 14,
  },
} as const;

const loadedHandling: Handling = {
  topSpeed: 5.6,
  reverseSpeed: 4.5,
  acceleration: 11,
  braking: 16,
  turnSpeed: 3,
  grip: 40,
};

/** What touches others. The fork only does if it carries something. */
const bodyHull: Hull = {
  circles: [
    { ahead: 0.42, radius: 0.66 },
    { ahead: -0.5, radius: 0.66 },
  ],
  weight: 6,
};
const loadedHull: Hull = {
  ...bodyHull,
  circles: [
    ...bodyHull.circles,
    { ahead: forklift.fork.ahead, radius: forklift.crate.half },
  ],
};
/** The tips of the fork, against crates it does not fit below. */
const forkHull: Hull = {
  circles: [{ ahead: forklift.fork.ahead, radius: 0.34 }],
  weight: 6,
};

export type Role = "DRIVER" | "LIFTER" | "GUARD";
const roles: readonly Role[] = ["DRIVER", "LIFTER", "GUARD"];

export interface ForkliftDetails {
  /** Who does what in both teams, by position and in the order of `roles`. */
  readonly crews: readonly (readonly number[])[];
}

/** A crate that is on nobody's fork. */
export interface Crate {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  /** 0 on the ground, 1 on top of another one. */
  readonly level: number;
}

/** Everything that changes, as the pawns tell it. */
export interface YardState {
  readonly crates: readonly Crate[];
  /** By team: how high the fork is, and which crate is on it. */
  readonly forks: readonly { height: number; load: number | undefined }[];
}

/** Where people sit, compared to the middle of the forklift. */
export const seats = {
  DRIVER: { ahead: 0, aside: 0 },
  LIFTER: { ahead: -0.85, aside: 0 },
} as const;

/** Crates are placed on a grid, so that a single number says where. */
const grid = 0.05;
const columns = Math.round((2 * forklift.halfWidth) / grid) + 1;
const rows = Math.round((2 * forklift.halfDepth) / grid) + 1;
const onFork = -1;

function packCrate(x: number, z: number, level: number): number {
  const column = Math.round((x + forklift.halfWidth) / grid);
  const row = Math.round((z + forklift.halfDepth) / grid);
  return column + columns * (row + rows * level);
}

function unpackCrate(id: number, packed: number): Crate {
  const column = packed % columns;
  const rest = Math.floor(packed / columns);
  return {
    id,
    x: round(column * grid - forklift.halfWidth),
    z: round((rest % rows) * grid - forklift.halfDepth),
    level: Math.floor(rest / rows),
  };
}

/** Which team somebody belongs to, and what they do there. */
export function findRole(
  { crews }: ForkliftDetails,
  position: number,
): { team: number; role: Role } {
  const team = crews.findIndex((crew) => crew.includes(position));
  const role = roles[crews[team]?.indexOf(position) ?? -1];
  if (!role) throw new RangeError(`Nobody has the position ${position}`);
  return { team, role };
}

/** To which side a team brings its crates: -1 is the left one. */
export function sideOf(team: number): number {
  return team === 0 ? -1 : 1;
}

/** To whom a place belongs, or undefined in the middle of the yard. */
export function findOwner(x: number): number | undefined {
  if (Math.abs(x) < forklift.zoneX) return undefined;
  return x < 0 ? 0 : 1;
}

/** The yard with both forklifts. Everything it does follows from the pawns. */
export class CrateYard {
  readonly details: ForkliftDetails;

  constructor(details: ForkliftDetails) {
    this.details = details;
  }

  readState(pawns: readonly Pawn[]): YardState {
    const { crews } = this.details;
    const drivers = crews.map(([driver = 0]) => pawns[driver]);
    // The first driver also carries the list of all crates.
    const [, , ...packed] = drivers[0]?.ride?.marks ?? [];
    return {
      crates: packed.flatMap((crate, id) =>
        crate === onFork ? [] : [unpackCrate(id, crate)],
      ),
      forks: drivers.map((driver) => {
        const [height = 0] = driver?.ride?.gauges ?? [];
        const load = driver?.ride?.marks[1] ?? onFork;
        return { height, load: load === onFork ? undefined : load };
      }),
    };
  }

  /** How many crates each team has in its zone. */
  countCrates(pawns: readonly Pawn[]): readonly number[] {
    const { crates, forks } = this.readState(pawns);
    const { crews } = this.details;
    const places = crates.map(({ x }) => x);
    forks.forEach(({ load }, team) => {
      const driver = pawns[crews[team]?.[0] ?? -1];
      if (load === undefined || !driver) return;
      places.push(placeOn(driver, forklift.fork.ahead).x);
    });
    return crews.map(
      (_, team) => places.filter((x) => findOwner(x) === team).length,
    );
  }

  readonly move: MovePawns = (pawns, inputs) => {
    const { crews } = this.details;
    const state = this.readState(pawns);
    const crates = new Map(state.crates.map((crate) => [crate.id, crate]));
    const keysOf = (position: number) => {
      const pawn = pawns[position];
      return inputs[position] ?? unpackKeys(pawn?.ride?.marks[0] ?? 4);
    };
    const drivers = crews.map(([driver = 0]) => pawns[driver] as Pawn);
    const loads = state.forks.map(({ load }) => load);
    const heights = state.forks.map(({ height }) => height);

    const cars = drivers.map((car, team) => {
      const isScraping =
        loads[team] !== undefined &&
        (heights[team] ?? 0) < forklift.fork.scraping;
      return steer(car, keysOf(crews[team]?.[0] ?? 0), isScraping);
    });
    cars.forEach((car, team) => {
      const [height, load] = [heights[team] ?? 0, loads[team]];
      keepOffCrates(car, height, load !== undefined, [...crates.values()]);
    });
    const { halfWidth, halfDepth } = forklift;
    const bounds = {
      fromX: -halfWidth,
      toX: halfWidth,
      fromZ: -halfDepth,
      toZ: halfDepth,
    };
    const hulls = loads.map((load) =>
      load === undefined ? bodyHull : loadedHull,
    );
    const crashes = separateVehicles(cars, hulls, { bounds }, 0.45);

    cars.forEach((car, team) => {
      const keys = keysOf(crews[team]?.[1] ?? 0);
      const next = lift(
        car,
        { height: heights[team] ?? 0, load: loads[team] },
        -Math.sign(keys.z),
        crates,
      );
      heights[team] = next.height;
      loads[team] = next.load;
    });
    for (const { other, speed } of crashes) {
      if (other === undefined || speed < forklift.crashSpeed) continue;
      cars.forEach((car, team) => {
        loads[team] = loseLoad(car, loads[team], crates);
      });
    }

    const moved = [...pawns];
    this.#moveGuards(moved, inputs, cars, [...crates.values()]);
    this.#shoveLoads(moved, pawns, cars, heights, loads, crates);

    const packed = Array.from({ length: forklift.crateCount }, (_, id) => {
      const crate = crates.get(id);
      return crate ? packCrate(crate.x, crate.z, crate.level) : onFork;
    });
    crews.forEach(([driver = 0, lifter = 0], team) => {
      const car = cars[team];
      if (!car) return;
      moved[driver] = {
        ...car,
        ride: {
          gauges: [heights[team] ?? 0],
          marks: [
            packKeys(keysOf(driver)),
            loads[team] ?? onFork,
            ...(team === 0 ? packed : []),
          ],
        },
      };
      const { ahead, aside } = seats.LIFTER;
      moved[lifter] = {
        ...(moved[lifter] as Pawn),
        ...placeOn(car, ahead, aside),
        velocityX: car.velocityX,
        velocityZ: car.velocityZ,
        facingX: car.facingX,
        facingZ: car.facingZ,
        ride: { gauges: [], marks: [packKeys(keysOf(lifter))] },
      };
    });
    return moved.map(roundVehicle);
  };

  /** Whoever is on foot walks like everywhere, but should look out. */
  #moveGuards(
    moved: Pawn[],
    inputs: readonly Input[],
    cars: readonly Pawn[],
    crates: readonly Crate[],
  ): void {
    const guards = this.details.crews.flatMap(([, , guard]) => guard ?? []);
    if (guards.length === 0) return;
    const { halfWidth, halfDepth, guard: rules } = forklift;
    const arena: Arena = {
      halfWidth,
      halfDepth,
      edge: "WALL",
      obstacles: crates.map(toObstacle),
    };
    const keys = guards.map((position) => {
      const { ride } = moved[position] as Pawn;
      return inputs[position] ?? unpackKeys(ride?.marks[0] ?? 4);
    });
    const walked = movePawns(
      guards.map((position) => moved[position] as Pawn),
      // Everybody is shown at the same moment, so nobody has to look back.
      keys.map((input) => ({ ...input, seenPawns: undefined })),
      arena,
      guards,
    );
    walked.forEach((pawn, index) => {
      for (const car of cars) {
        for (const { ahead, radius } of bodyHull.circles) {
          const middle = placeOn(car, ahead);
          const [x, z] = [pawn.x - middle.x, pawn.z - middle.z];
          const distance = Math.sqrt(x * x + z * z);
          const overlap = radius + bodyRadius - distance;
          if (overlap <= 0 || distance === 0 || pawn.y > 1.3) continue;
          const [awayX, awayZ] = [x / distance, z / distance];
          pawn.x += awayX * overlap;
          pawn.z += awayZ * overlap;
          const speed = car.velocityX * awayX + car.velocityZ * awayZ;
          if (speed < rules.knockSpeed || pawn.staggerSteps > 0) continue;
          pawn.velocityX = awayX * rules.knock;
          pawn.velocityZ = awayZ * rules.knock;
          pawn.staggerSteps = rules.staggerSteps;
        }
      }
      const limitX = halfWidth - bodyRadius;
      const limitZ = halfDepth - bodyRadius;
      pawn.x = Math.min(limitX, Math.max(-limitX, pawn.x));
      pawn.z = Math.min(limitZ, Math.max(-limitZ, pawn.z));
      moved[guards[index] ?? 0] = {
        ...pawn,
        ride: { gauges: [], marks: [packKeys(keys[index] ?? idle)] },
      };
    });
  }

  #shoveLoads(
    moved: readonly Pawn[],
    before: readonly Pawn[],
    cars: readonly Pawn[],
    heights: readonly number[],
    loads: (number | undefined)[],
    crates: Map<number, Crate>,
  ): void {
    this.details.crews.forEach(([, , guard], team) => {
      const pawn = moved[guard ?? -1];
      const other = 1 - team;
      const car = cars[other];
      if (guard === undefined || !pawn || !car) return;
      const isShoving =
        pawn.shoveCoolDownSteps === shoveCoolDown &&
        before[guard]?.shoveCoolDownSteps !== shoveCoolDown;
      if (!isShoving || (heights[other] ?? 0) > forklift.guard.highest) return;
      const load = placeOn(car, forklift.fork.ahead);
      const [x, z] = [load.x - pawn.x, load.z - pawn.z];
      const distance = Math.sqrt(x * x + z * z);
      if (distance > forklift.guard.reach) return;
      if (x * pawn.facingX + z * pawn.facingZ < 0) return;
      loads[other] = loseLoad(car, loads[other], crates);
    });
  }
}

function toObstacle({ x, z, level }: Crate): Obstacle {
  const { half, height } = forklift.crate;
  return {
    x,
    z,
    halfWidth: half,
    halfDepth: half,
    height: (level + 1) * height,
  };
}

/**
 * Keys mean directions on the screen. If one points backwards, the forklift goes
 * there in reverse, because nobody wants to turn around with a crate in front.
 */
function steer(car: Pawn, keys: Input, isScraping: boolean): Pawn {
  const handling = isScraping
    ? {
        ...loadedHandling,
        topSpeed: loadedHandling.topSpeed * forklift.fork.scrapingSpeed,
        reverseSpeed: loadedHandling.reverseSpeed * forklift.fork.scrapingSpeed,
      }
    : loadedHandling;
  const [keyX, keyZ] = [Math.sign(keys.x), Math.sign(keys.z)];
  if (keyX === 0 && keyZ === 0) {
    return { ...drive(car, { thrust: 0, turn: 0 }, handling) };
  }
  const length = Math.sqrt(keyX * keyX + keyZ * keyZ);
  const [x, z] = [keyX / length, keyZ / length];
  const ahead = x * car.facingX + z * car.facingZ;
  // Whoever already reverses goes on with it while turning.
  const limit = speedsOf(car).ahead < -0.5 ? 0.25 : -0.3;
  const direction = ahead < limit ? -1 : 1;
  const turn = turnTowards(car, x * direction, z * direction, handling);
  // In a tight curve, it slows down, or it would never get to a crate.
  const thrust = direction * Math.max(0.3, Math.abs(ahead));
  return drive(car, { thrust, turn }, handling);
}

function keepOffCrates(
  car: Pawn,
  height: number,
  isLoaded: boolean,
  crates: readonly Crate[],
): void {
  const obstacles = crates.filter(({ level }) => level === 0).map(toObstacle);
  separateVehicles([car], [bodyHull], { obstacles });
  const { crate, fork } = forklift;
  // The fork fits below a crate, but nowhere else through it. What hangs on it
  // has to be high enough for the way across.
  const blocking = crates.filter(({ level }) => {
    const bottom = level * crate.height;
    const isBelowTop = height < bottom + crate.height - 0.04;
    return (
      isBelowTop &&
      (isLoaded
        ? height + crate.height > bottom + 0.02
        : height > bottom + fork.pocket)
    );
  });
  const hull: Hull = isLoaded
    ? { ...forkHull, circles: [{ ahead: fork.ahead, radius: crate.half }] }
    : forkHull;
  separateVehicles([car], [hull], { obstacles: blocking.map(toObstacle) });
}

/** Whether a crate would land on another one there. */
function isAbove(place: { x: number; z: number }, crate: Crate): boolean {
  const size = 2 * forklift.crate.half * 0.86;
  return (
    Math.abs(crate.x - place.x) < size && Math.abs(crate.z - place.z) < size
  );
}

/** What the ground is like where a crate would hang. */
function findSupport(
  x: number,
  z: number,
  crates: Iterable<Crate>,
): Crate | undefined {
  let highest: Crate | undefined;
  for (const crate of crates) {
    if (!isAbove({ x, z }, crate)) continue;
    if (!highest || crate.level > highest.level) highest = crate;
  }
  return highest;
}

/** Moves the fork, and picks up or puts down whatever is there. */
function lift(
  car: Pawn,
  { height: before, load }: { height: number; load: number | undefined },
  direction: number,
  crates: Map<number, Crate>,
): { height: number; load: number | undefined } {
  const { fork, crate } = forklift;
  const place = placeOn(car, fork.ahead);
  // Without a crate, the fork may come to rest on top of one.
  const below = [...crates.values()]
    .filter((one) => load === undefined && isAbove(place, one))
    .map(({ level }) => (level + 1) * crate.height)
    .filter((top) => top <= before + 0.02);
  const goal = direction > 0 ? fork.top : Math.max(0, ...below);
  const change = (Math.abs(direction) * fork.speed) / stepsPerSecond;
  const height = approach(before, goal, change);
  if (load !== undefined) {
    const support = findSupport(place.x, place.z, crates.values());
    const level = support ? support.level + 1 : 0;
    const bottom = level * crate.height;
    if (height > bottom || direction >= 0) return { height, load };
    // Nobody can put a third one on top.
    if (level >= forklift.levels) return { height: before, load };
    const { x, z } = support ?? keepInYard(place);
    crates.set(load, { id: load, x, z, level });
    return { height: bottom, load: undefined };
  }
  if (direction <= 0) return { height, load };
  const candidates = [...crates.values()].filter(({ x, z, level }) => {
    const gap = height - level * crate.height;
    const [awayX, awayZ] = [x - place.x, z - place.z];
    return (
      gap > 0 &&
      gap < fork.pocket &&
      awayX * awayX + awayZ * awayZ < fork.reach * fork.reach
    );
  });
  const lifted = candidates.find(
    (one) => findSupport(one.x, one.z, crates.values())?.id === one.id,
  );
  if (lifted) crates.delete(lifted.id);
  return { height, load: lifted?.id };
}

/** The crate falls off the fork and stays where it lands. */
function loseLoad(
  car: Pawn,
  load: number | undefined,
  crates: Map<number, Crate>,
): undefined {
  if (load === undefined) return;
  const place = keepInYard(placeOn(car, forklift.fork.ahead + 0.25));
  const support = findSupport(place.x, place.z, crates.values());
  // Two high is no problem, but on top of that it slides off.
  const level = support ? support.level + 1 : 0;
  const isOnTop = support !== undefined && level < forklift.levels;
  const { x, z } = isOnTop
    ? support
    : support
      ? findFreePlace(place, crates)
      : place;
  crates.set(load, { id: load, x, z, level: isOnTop ? level : 0 });
}

function findFreePlace(
  { x, z }: { x: number; z: number },
  crates: Map<number, Crate>,
): { x: number; z: number } {
  for (let distance = 1; distance < 5; distance += 0.5) {
    for (const [sideX, sideZ] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ] as const) {
      const place = keepInYard({
        x: x + sideX * distance,
        z: z + sideZ * distance,
      });
      if (!findSupport(place.x, place.z, crates.values())) return place;
    }
  }
  return { x, z };
}

function keepInYard({ x, z }: { x: number; z: number }) {
  const limitX = forklift.halfWidth - forklift.crate.half;
  const limitZ = forklift.halfDepth - forklift.crate.half;
  return {
    x: Math.min(limitX, Math.max(-limitX, x)),
    z: Math.min(limitZ, Math.max(-limitZ, z)),
  };
}

/** Belongs to nobody yet, and both can get there first. */
const middleCrate: Omit<Crate, "id"> = { x: 0, z: 0, level: 0 };

/** The crates of the left team. The right one has the same, mirrored. */
const startingCrates: readonly Omit<Crate, "id">[] = [
  { x: -7.8, z: -3.1, level: 0 },
  { x: -7.8, z: 0, level: 0 },
  { x: -7.8, z: 0, level: 1 },
  { x: -7.8, z: 3.1, level: 0 },
  { x: -5.8, z: 1.55, level: 0 },
];

function drawCrews(figureCount: number, random: Random): number[][] {
  const size = figureCount / 2;
  return [0, 1].map((team) => {
    const crew = Array.from(
      { length: size },
      (_, index) => index + team * size,
    );
    // Otherwise, the same people would drive in every round.
    const first = drawInteger(random, 0, size - 1);
    return crew.map((_, index) => crew[(index + first) % size] ?? 0);
  });
}

export function createForkliftPawns({ crews }: ForkliftDetails): Pawn[] {
  const pawns: Pawn[] = [];
  const mirror = (crate: Omit<Crate, "id">) => ({
    ...crate,
    x: -crate.x,
    z: -crate.z,
  });
  const packed = [
    ...startingCrates,
    ...startingCrates.map(mirror),
    middleCrate,
  ].map(({ x, z, level }) => packCrate(x, z, level));
  crews.forEach(([driver = 0, lifter = 0, guard], team) => {
    const side = sideOf(team);
    const car: Pawn = {
      ...createPawn(side * 4.9, side * 1.1),
      facingX: -side,
      facingZ: 0,
      ride: {
        gauges: [0.3],
        marks: [4, onFork, ...(team === 0 ? packed : [])],
      },
    };
    pawns[driver] = car;
    const { ahead, aside } = seats.LIFTER;
    const { x, z } = placeOn(car, ahead, aside);
    pawns[lifter] = { ...car, x, z, ride: { gauges: [], marks: [4] } };
    if (guard === undefined) return;
    pawns[guard] = {
      ...createPawn(side * 4.6, side * -2.2),
      facingX: -side,
      facingZ: 0,
      ride: { gauges: [], marks: [4] },
    };
  });
  return pawns;
}

export function createForkliftRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { yard: CrateYard } {
  const details: ForkliftDetails = { crews: drawCrews(figureCount, random) };
  const yard = new CrateYard(details);
  const pawns = createForkliftPawns(details);
  let counts = yard.countCrates(pawns);
  let isOver = false;

  return {
    yard,
    details,
    pawns,
    step: (before, inputs, step) => {
      const moved = yard.move(before, inputs, step);
      if (isOver) return moved;
      counts = yard.countCrates(moved);
      const { duration, overtime } = forklift;
      const isDecided = counts[0] !== counts[1];
      isOver = step >= duration + (isDecided ? 0 : overtime);
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank: () => {
      const [first = 0, second = 0] = counts;
      const [left = [], right = []] = details.crews.map((crew) =>
        crew.toSorted((one, other) => one - other),
      );
      if (first === second) return [[...left, ...right]];
      return first > second ? [left, right] : [right, left];
    },
  };
}
