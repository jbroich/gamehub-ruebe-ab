// Staplerfahrer: a loading yard with a pile of crates in the middle. Each team
// has a forklift with one at the wheel and one at the fork, and with three, the
// last one carries by hand. Whoever has more crates in the own store wins.

import {
  bodyRadius,
  createPawn,
  idle,
  movePawns,
  round,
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
import { findGrowth, growField } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Meters and seconds, times in steps. */
export const forklift = {
  /** With four figures, see `growField`. */
  halfWidth: 8.6,
  halfDepth: 4.7,
  /** Whatever lies further out than this belongs to the team of this side. */
  zoneX: 3.5,
  duration: 45 * stepsPerSecond,
  /** In a tie, the next crate decides, but nobody waits for it forever. */
  overtime: 12 * stepsPerSecond,
  crate: { half: 0.46, height: 0.86 },
  /** The marked places in every store. */
  slots: { columns: 3, distance: 1.12, margin: 0.75, widest: 2 },
  fork: {
    /** So high it carries, which is above every crate on the ground. */
    top: 1.05,
    /** So far it goes up without anything on it, to show that it works. */
    emptyTop: 0.4,
    speed: 2.8,
    /** How far in front of the middle a crate hangs. */
    ahead: 1.62,
    /** It finds every crate whose middle is that close to its own. */
    reach: 1.05,
    /**
     * After putting one down anywhere but at home, it takes a moment. So nobody
     * gets anywhere by pressing up and down all the time.
     */
    restSteps: 32,
  },
  /** Whoever is hit harder than this loses the crate. */
  crashSpeed: 3.4,
  hands: {
    /** Compared to somebody who carries nothing. */
    speed: 0.62,
    /** From the middle of a body to the crate it can take. */
    reach: 0.36,
    /** Somebody who has just put one down looks for another one first. */
    restSteps: 12,
  },
  /** Faster than this, a forklift knocks everybody over. */
  knock: { from: 2.4, speed: 6.5, staggerSteps: 14 },
} as const;

const handling: Handling = {
  topSpeed: 5.6,
  reverseSpeed: 4.8,
  acceleration: 12,
  braking: 17,
  turnSpeed: 3.4,
  grip: 40,
};

const bodyHull: Hull = {
  circles: [
    { ahead: 0.42, radius: 0.66 },
    { ahead: -0.5, radius: 0.66 },
  ],
  weight: 6,
};

export type Role = "DRIVER" | "LIFTER" | "CARRIER";
const roles: readonly Role[] = ["DRIVER", "LIFTER", "CARRIER"];

export interface ForkliftDetails {
  /** Who does what in both teams, by position and in the order of `roles`. */
  readonly crews: readonly (readonly number[])[];
}

interface Place {
  readonly x: number;
  readonly z: number;
}

/** A crate that lies on the ground. */
export interface Crate extends Place {
  readonly id: number;
}

/** Everything that changes, as the pawns tell it. */
export interface YardState {
  readonly crates: readonly Crate[];
  /** By team: how high the fork is, and which crate is on it. */
  readonly forks: readonly {
    readonly height: number;
    readonly load: number | undefined;
  }[];
  /** By team, which crate whoever is on foot carries. */
  readonly hands: readonly (number | undefined)[];
}

/** Where people sit, compared to the middle of the forklift. */
export const seats = {
  DRIVER: { ahead: 0, aside: 0 },
  LIFTER: { ahead: -0.85, aside: 0 },
} as const;

/** Crates are placed on a grid, so that a single number says where. */
const grid = 0.05;
const shift = 20;
const columnCount = (2 * shift) / grid;
const carried = -1;
const noKeys = packKeys(idle);

function packCrate({ x, z }: Place): number {
  const column = Math.round((x + shift) / grid);
  return column + columnCount * Math.round((z + shift) / grid);
}

function unpackCrate(id: number, packed: number): Crate {
  const column = packed % columnCount;
  const row = Math.floor(packed / columnCount);
  return {
    id,
    x: round(column * grid - shift),
    z: round(row * grid - shift),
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

/** The yard with both forklifts. Everything it does follows from the pawns. */
export class CrateYard {
  readonly details: ForkliftDetails;
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly zoneX: number;
  /** By team, the best ones first: at the wall, and in the middle of it. */
  readonly slots: readonly (readonly Place[])[];

  constructor(details: ForkliftDetails) {
    this.details = details;
    const figureCount = details.crews.flat().length;
    const { halfWidth, halfDepth } = growField(forklift, figureCount);
    this.halfWidth = halfWidth;
    this.halfDepth = halfDepth;
    this.zoneX = round(forklift.zoneX * findGrowth(figureCount).width);
    this.slots = [0, 1].map((team) => this.#createSlots(sideOf(team)));
  }

  #createSlots(side: number): Place[] {
    const { columns, distance, margin, widest } = forklift.slots;
    const way = 2 * (this.halfDepth - margin);
    // So close to each other that no forklift gets stuck between two of them.
    const rows = Math.ceil(way / widest) + 1;
    const depths = Array.from(
      { length: rows },
      (_, row) => (row / (rows - 1) - 0.5) * way,
    ).toSorted((one, other) => Math.abs(one) - Math.abs(other));
    return Array.from({ length: columns }, (_, column) =>
      depths.map((z) => ({
        x: round(side * (this.halfWidth - margin - column * distance)),
        z: round(z),
      })),
    ).flat();
  }

  /** To whom a place belongs, or undefined in the middle of the yard. */
  findOwner(x: number): number | undefined {
    if (Math.abs(x) < this.zoneX) return undefined;
    return x < 0 ? 0 : 1;
  }

  readState(pawns: readonly Pawn[]): YardState {
    const { crews } = this.details;
    const drivers = crews.map(([driver = 0]) => pawns[driver]);
    // The first driver also carries the list of all crates.
    const [, , , ...packed] = drivers[0]?.ride?.marks ?? [];
    const readLoad = (pawn: Pawn | undefined) => {
      const load = pawn?.ride?.marks[1] ?? carried;
      return load < 0 ? undefined : load;
    };
    return {
      crates: packed.flatMap((crate, id) =>
        crate === carried ? [] : [unpackCrate(id, crate)],
      ),
      forks: drivers.map((driver) => {
        const [height = 0] = driver?.ride?.gauges ?? [];
        return { height, load: readLoad(driver) };
      }),
      hands: crews.map(([, , carrier = -1]) => readLoad(pawns[carrier])),
    };
  }

  /** How many crates lie in the store of each team. */
  countCrates(pawns: readonly Pawn[]): readonly number[] {
    const { crates } = this.readState(pawns);
    return this.details.crews.map(
      (_, team) => crates.filter(({ x }) => this.findOwner(x) === team).length,
    );
  }

  readonly move: MovePawns = (pawns, inputs) => {
    const { crews } = this.details;
    const state = this.readState(pawns);
    const crates = new Map(state.crates.map((crate) => [crate.id, crate]));
    const keysOf = (position: number) =>
      inputs[position] ?? unpackKeys(pawns[position]?.ride?.marks[0] ?? noKeys);
    const drivers = crews.map(([driver = 0]) => pawns[driver] as Pawn);
    const cars = drivers.map((car, team) =>
      steer(
        car,
        keysOf(crews[team]?.[0] ?? 0),
        state.forks[team]?.load !== undefined,
      ),
    );
    const crashes = this.#separate(cars, [...crates.values()]);

    const loads = state.forks.map(({ load }) => load);
    const heights = state.forks.map(({ height }) => height);
    const rests = drivers.map(({ ride }) => ride?.marks[2] ?? 0);
    cars.forEach((car, team) => {
      const keys = keysOf(crews[team]?.[1] ?? 0);
      const wish = -Math.sign(keys.z);
      const fork = placeOn(car, forklift.fork.ahead);
      const { top, emptyTop, speed, reach } = forklift.fork;
      const height = heights[team] ?? 0;
      let load = loads[team];
      // While it carries something, this only says whether it is on its way down.
      let rest = rests[team] ?? 0;
      if (load === undefined) rest = Math.max(0, rest - 1);
      if (load === undefined && wish > 0 && rest === 0) {
        load = findClosest(fork, crates.values(), reach)?.id;
        if (load !== undefined) crates.delete(load);
      } else if (load !== undefined && wish < 0) rest = 1;
      const isLowering = load !== undefined && rest > 0;
      const goal =
        load === undefined ? (wish > 0 ? emptyTop : 0) : isLowering ? 0 : top;
      const next = approach(height, goal, speed / stepsPerSecond);
      if (load !== undefined && isLowering && next === 0) {
        // Backwards or forwards, whoever is at home can unload.
        const isHome = [car, fork].some(({ x }) => this.findOwner(x) === team);
        this.#putDown(load, fork, cars, crates, isHome ? team : undefined);
        [load, rest] = [undefined, isHome ? 0 : forklift.fork.restSteps];
      }
      [heights[team], loads[team], rests[team]] = [next, load, rest];
    });
    for (const { vehicle, other, speed } of crashes) {
      if (other === undefined || speed < forklift.crashSpeed) continue;
      // Whoever was slower did not see it coming.
      const [one, two] = [vehicle, other].map((team) =>
        Math.abs(speedsOf(drivers[team] as Pawn).ahead),
      );
      const victim = (one ?? 0) < (two ?? 0) ? vehicle : other;
      const load = loads[victim];
      if (load === undefined) continue;
      const fork = placeOn(cars[victim] as Pawn, forklift.fork.ahead + 0.2);
      this.#putDown(load, fork, cars, crates);
      [loads[victim], rests[victim]] = [undefined, forklift.fork.restSteps];
    }

    const moved = [...pawns];
    this.#moveCarriers(moved, keysOf, state.hands, cars, crates);
    const crateCount = countAll(crews.flat().length);
    const packed = Array.from({ length: crateCount }, (_, id) => {
      const crate = crates.get(id);
      return crate ? packCrate(crate) : carried;
    });
    crews.forEach(([driver = 0, lifter = 0], team) => {
      const car = cars[team];
      if (!car) return;
      const marks = [
        packKeys(keysOf(driver)),
        loads[team] ?? carried,
        rests[team] ?? 0,
        ...(team === 0 ? packed : []),
      ];
      moved[driver] = { ...car, ride: { gauges: [heights[team] ?? 0], marks } };
      const { ahead, aside } = seats.LIFTER;
      moved[lifter] = {
        ...car,
        ...placeOn(car, ahead, aside),
        ride: { gauges: [], marks: [packKeys(keysOf(lifter))] },
      };
    });
    return moved.map(roundVehicle);
  };

  #separate(cars: Pawn[], crates: readonly Crate[]) {
    const { halfWidth, halfDepth } = this;
    const bounds = {
      fromX: -halfWidth,
      toX: halfWidth,
      fromZ: -halfDepth,
      toZ: halfDepth,
    };
    const obstacles = crates.map(toObstacle);
    const hulls = cars.map(() => bodyHull);
    return separateVehicles(cars, hulls, { obstacles, bounds }, 0.45);
  }

  /**
   * Whoever unloads in the own store throws the crate onto a free place there,
   * so nobody ever has to look for one. Everywhere else, it stays where it is.
   */
  #putDown(
    id: number,
    place: Place,
    cars: readonly Pawn[],
    crates: Map<number, Crate>,
    store?: number,
  ): void {
    const isFree = ({ x, z }: Place) =>
      [...crates.values()].every(
        (crate) => Math.hypot(crate.x - x, crate.z - z) > 0.95,
      ) && cars.every((car) => Math.hypot(car.x - x, car.z - z) > 1.45);
    const limitX = this.halfWidth - forklift.slots.margin;
    const limitZ = this.halfDepth - forklift.slots.margin;
    const around = [0, 1, 1.6, 2.4, 3.4].flatMap((distance) =>
      Array.from({ length: 8 }, (_, index) => {
        const angle = (index * Math.PI) / 4;
        const x = place.x + Math.cos(angle) * distance;
        const z = place.z + Math.sin(angle) * distance;
        return {
          x: Math.min(limitX, Math.max(-limitX, x)),
          z: Math.min(limitZ, Math.max(-limitZ, z)),
        };
      }),
    );
    const distanceTo = ({ x, z }: Place) =>
      Math.hypot(x - place.x, z - place.z);
    // The wall first, or there would be less and less room to drive.
    const rate = (slot: Place) => distanceTo(slot) - 1.5 * Math.abs(slot.x);
    const free = (store === undefined ? [] : (this.slots[store] ?? []))
      .filter(isFree)
      .toSorted((one, two) => rate(one) - rate(two));
    const [goal = place] = [...free, ...around.filter(isFree)];
    crates.set(id, unpackCrate(id, packCrate(goal)));
  }

  /** Whoever is on foot walks like everywhere, but should look out. */
  #moveCarriers(
    moved: Pawn[],
    keysOf: (position: number) => Input,
    hands: readonly (number | undefined)[],
    cars: readonly Pawn[],
    crates: Map<number, Crate>,
  ): void {
    const carriers = this.details.crews.flatMap(
      ([, , carrier]) => carrier ?? [],
    );
    if (carriers.length === 0) return;
    const { halfWidth, halfDepth } = this;
    const { hands: rules, knock } = forklift;
    const arena: Arena = {
      halfWidth,
      halfDepth,
      edge: "WALL",
      obstacles: [...crates.values()].map(toObstacle),
    };
    const before = carriers.map((position) => moved[position] as Pawn);
    const keys = carriers.map(keysOf);
    const walked = movePawns(
      before,
      // Everybody is shown at the same moment, so nobody has to look back.
      keys.map((input) => ({ ...input, seenPawns: undefined })),
      arena,
      carriers,
    );
    walked.forEach((pawn, team) => {
      const last = before[team] as Pawn;
      let load = hands[team];
      let rest = Math.max(0, (last.ride?.marks[2] ?? 0) - 1);
      if (load !== undefined && pawn.staggerSteps === 0) {
        pawn.x = last.x + (pawn.x - last.x) * rules.speed;
        pawn.z = last.z + (pawn.z - last.z) * rules.speed;
      }
      for (const car of cars) knockOver(pawn, car);
      const limitX = halfWidth - bodyRadius;
      const limitZ = halfDepth - bodyRadius;
      pawn.x = Math.min(limitX, Math.max(-limitX, pawn.x));
      pawn.z = Math.min(limitZ, Math.max(-limitZ, pawn.z));

      const isHit = pawn.staggerSteps > last.staggerSteps;
      const isHome = this.findOwner(pawn.x) === team;
      if (load !== undefined && (isHit || isHome)) {
        this.#putDown(load, pawn, cars, crates, isHome ? team : undefined);
        load = undefined;
        rest = isHit ? knock.staggerSteps + 10 : rules.restSteps;
      } else if (load === undefined && rest === 0 && pawn.staggerSteps === 0) {
        // What is already at home stays there.
        const others = [...crates.values()].filter(
          ({ x }) => this.findOwner(x) !== team,
        );
        const reach = rules.reach + bodyRadius + forklift.crate.half;
        load = findClosest(pawn, others, reach)?.id;
        if (load !== undefined) crates.delete(load);
      }
      moved[carriers[team] ?? 0] = {
        ...pawn,
        ride: {
          gauges: [],
          marks: [packKeys(keys[team] ?? idle), load ?? carried, rest],
        },
      };
    });
  }
}

function toObstacle({ x, z }: Crate): Obstacle {
  const { half, height } = forklift.crate;
  return { x, z, halfWidth: half, halfDepth: half, height };
}

function findClosest(
  { x, z }: Place,
  crates: Iterable<Crate>,
  reach: number,
): Crate | undefined {
  let closest: Crate | undefined;
  let least = reach;
  for (const crate of crates) {
    const distance = Math.hypot(crate.x - x, crate.z - z);
    if (distance >= least) continue;
    [closest, least] = [crate, distance];
  }
  return closest;
}

/** Pushes somebody out of the way of a forklift, and over if it is fast. */
function knockOver(pawn: Pawn, car: Pawn): void {
  const { knock } = forklift;
  for (const { ahead, radius } of bodyHull.circles) {
    const middle = placeOn(car, ahead);
    const [x, z] = [pawn.x - middle.x, pawn.z - middle.z];
    const distance = Math.hypot(x, z);
    const overlap = radius + bodyRadius - distance;
    if (overlap <= 0 || distance === 0 || pawn.y > 1.3) continue;
    const [awayX, awayZ] = [x / distance, z / distance];
    pawn.x += awayX * overlap;
    pawn.z += awayZ * overlap;
    const speed = car.velocityX * awayX + car.velocityZ * awayZ;
    if (speed < knock.from || pawn.staggerSteps > 0) continue;
    pawn.velocityX = awayX * knock.speed;
    pawn.velocityZ = awayZ * knock.speed;
    pawn.staggerSteps = knock.staggerSteps;
  }
}

/**
 * Keys mean directions on the screen. An empty forklift turns there, so its fork
 * always comes first. With a crate on it, it rather goes backwards, because
 * nobody has the time to turn around.
 */
function steer(car: Pawn, keys: Input, isLoaded: boolean): Pawn {
  const [keyX, keyZ] = [Math.sign(keys.x), Math.sign(keys.z)];
  if (keyX === 0 && keyZ === 0) {
    return { ...drive(car, { thrust: 0, turn: 0 }, handling) };
  }
  const length = Math.sqrt(keyX * keyX + keyZ * keyZ);
  const [x, z] = [keyX / length, keyZ / length];
  const ahead = x * car.facingX + z * car.facingZ;
  // Whoever already reverses goes on with it while turning.
  const limit = speedsOf(car).ahead < -0.5 ? 0.25 : -0.3;
  const direction = isLoaded && ahead < limit ? -1 : 1;
  const turn = turnTowards(car, x * direction, z * direction, handling);
  // In a tight curve, it slows down, or it would never get to a crate.
  const thrust = direction * Math.max(0.3, Math.abs(ahead));
  return drive(car, { thrust, turn }, handling);
}

/** In the middle, where both teams are equally far away from them. */
const pile: readonly Place[] = [
  { x: 0, z: 0 },
  { x: -1.25, z: -1.75 },
  { x: 1.25, z: 1.75 },
  { x: 1.25, z: -1.75 },
  { x: -1.25, z: 1.75 },
  { x: 0, z: -3.5 },
  { x: 0, z: 3.5 },
];
/** With six, there is more to do, and more room for it. */
const morePile: readonly Place[] = [
  { x: -2.7, z: 0 },
  { x: 2.7, z: 0 },
  { x: -2.7, z: -3.5 },
  { x: 2.7, z: 3.5 },
];

function listPile(figureCount: number): readonly Place[] {
  return figureCount > 4 ? [...pile, ...morePile] : pile;
}
/** So many each team already has, so that there is something to steal. */
const ownCrates = 2;

/** How many crates there are altogether. */
export function countAll(figureCount: number): number {
  return listPile(figureCount).length + 2 * ownCrates;
}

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

export function createForkliftPawns(details: ForkliftDetails): Pawn[] {
  const yard = new CrateYard(details);
  const { crews } = details;
  const pawns: Pawn[] = [];
  const places = [
    ...listPile(crews.flat().length),
    ...yard.slots.flatMap((slots) => slots.slice(1, 1 + ownCrates)),
  ];
  const packed = places.map(packCrate);
  crews.forEach(([driver = 0, lifter = 0, carrier], team) => {
    const side = sideOf(team);
    const car: Pawn = {
      ...createPawn(side * (yard.zoneX + 1.2), side * 1.1),
      facingX: -side,
      facingZ: 0,
    };
    const marks = [noKeys, carried, 0, ...(team === 0 ? packed : [])];
    pawns[driver] = { ...car, ride: { gauges: [0], marks } };
    const { ahead, aside } = seats.LIFTER;
    const seat = placeOn(car, ahead, aside);
    pawns[lifter] = { ...car, ...seat, ride: { gauges: [], marks: [noKeys] } };
    if (carrier === undefined) return;
    pawns[carrier] = {
      ...createPawn(side * (yard.zoneX + 0.6), side * -2.2),
      facingX: -side,
      facingZ: 0,
      ride: { gauges: [], marks: [noKeys, carried, 0] },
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
