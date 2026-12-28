import {
  findRole,
  forklift,
  sideOf,
  type Crate,
  type CrateYard,
  type YardState,
} from "../../shared/minigames/forklift.ts";
import { idle, type Input, type Pawn } from "../../shared/movement.ts";
import { drawInteger, type Random } from "../../shared/random.ts";
import { placeOn } from "../../shared/vehicle.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** So often it thinks again about what to do. */
  readonly pause: number;
  /** So long after something happened, it reacts to it. */
  readonly reaction: number;
  /** How far beside the best line it drives, in meters. */
  readonly sloppiness: number;
  /** The share of chances to ram somebody that it uses. */
  readonly aggression: number;
  /**
   * So many meters it drives further for a crate of the others. Whoever takes one
   * of those has more, and the others have less.
   */
  readonly malice: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    pause: 40,
    reaction: 24,
    sloppiness: 0.55,
    aggression: 0.05,
    malice: -2,
  },
  AVERAGE: {
    pause: 26,
    reaction: 14,
    sloppiness: 0.35,
    aggression: 0.12,
    malice: 0,
  },
  STRONG: {
    pause: 14,
    reaction: 7,
    sloppiness: 0.15,
    aggression: 0.2,
    malice: 2,
  },
};

interface Place {
  readonly x: number;
  readonly z: number;
}

/** Everything a member of a crew has to know. */
interface Situation extends YardState {
  readonly me: Pawn;
  readonly car: Pawn;
  readonly otherCar: Pawn;
  /** What hangs on the own fork, and on the one of the others. */
  readonly load: number | undefined;
  readonly otherLoad: number | undefined;
}

/** Does its part of the work with nothing but the keys a player has. */
export function createForkliftBot(
  yard: CrateYard,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { team, role } = findRole(yard.details, position);
  const create = {
    DRIVER: createDriver,
    LIFTER: createLifter,
    CARRIER: createCarrier,
  }[role];
  const think = create(yard, team, weaknesses[strength], random);
  const { crews } = yard.details;

  return (pawns, step) => {
    const [car, otherCar] = [team, 1 - team].map(
      (number) => pawns[crews[number]?.[0] ?? -1],
    );
    const me = pawns[position];
    if (!me || !car || !otherCar) return idle;
    const state = yard.readState(pawns);
    const [load, otherLoad] = [team, 1 - team].map(
      (number) => state.forks[number]?.load,
    );
    return think({ ...state, me, car, otherCar, load, otherLoad }, step);
  };
}

type Think = (situation: Situation, step: number) => Input;
type CreateRole = (
  yard: CrateYard,
  team: number,
  weakness: Weaknesses,
  random: Random,
) => Think;

/** So long a driver waits in front of a crate, in steps. */
const longestWait = 45;

/** What somebody gets to without moving something else first. */
function findFree(yard: CrateYard, team: number, crates: readonly Crate[]) {
  const side = sideOf(team);
  return crates.filter(({ id, x, z }) => {
    if (yard.findOwner(x) === team) return false;
    return !crates.some(
      (other) =>
        other.id !== id &&
        yard.findOwner(other.x) !== team &&
        Math.abs(other.z - z) < 0.8 &&
        (other.x - x) * side > 0,
    );
  });
}

/** Whoever has not come any further than that is stuck, in meters. */
const leastWay = 0.5;

/** Notices when it is not getting anywhere, and tries something else. */
function createEscape(random: Random, patience: number) {
  let last: Place = { x: Infinity, z: Infinity };
  let stuckSteps = 0;
  let attempts = 0;
  let until = 0;
  let escape = idle;
  return (wish: Input, me: Place, step: number): Input => {
    if (step < until) return escape;
    if (Math.hypot(me.x - last.x, me.z - last.z) > leastWay) {
      last = { x: me.x, z: me.z };
      stuckSteps = 0;
      attempts = Math.max(0, attempts - 0.1);
    }
    if (wish.x !== 0 || wish.z !== 0) stuckSteps++;
    if (stuckSteps < patience) return wish;
    stuckSteps = 0;
    attempts++;
    until = step + Math.round(drawInteger(random, 10, 18) * attempts);
    const pick = () => drawInteger(random, 0, 1) * 2 - 1;
    // At first back, and if that does not help, anywhere.
    escape =
      attempts < 2
        ? { ...idle, x: -wish.x, z: wish.z === 0 ? pick() : -wish.z }
        : { ...idle, x: pick(), z: drawInteger(random, -1, 1) };
    return escape;
  };
}

/**
 * Always looks to the other side: it takes a crate from the front, and drives
 * home backwards.
 */
const createDriver: CreateRole = (yard, team, weakness, random) => {
  const side = sideOf(team);
  const free = createEscape(random, 34);
  let target: number | undefined;
  let error = 0;
  let thinksAgainAt = 0;
  let isRamming = false;
  let waitedSteps = 0;

  function decide({ crates, car, load, otherCar, otherLoad }: Situation): void {
    error = weakness.sloppiness * (2 * random() - 1);
    const distance = Math.hypot(otherCar.x - car.x, otherCar.z - car.z);
    isRamming =
      load === undefined &&
      otherLoad !== undefined &&
      distance < 6 &&
      random() < weakness.aggression;
    const rate = ({ id, x, z }: Crate) =>
      Math.abs(x - car.x) +
      1.5 * Math.abs(z - car.z) -
      (yard.findOwner(x) === undefined ? 0 : weakness.malice) -
      // Whoever changes their mind all the time gets nothing.
      (id === target ? 2.5 : 0);
    const [best] = findFree(yard, team, crates).toSorted(
      (one, other) => rate(one) - rate(other),
    );
    target = best?.id;
  }

  function findWish(situation: Situation): Input {
    const { car, crates, load, otherCar } = situation;
    if (load !== undefined) {
      const home = side * (yard.zoneX + 0.6);
      if ((car.x - home) * side > 0) return idle;
      return goTo(car, { x: home + side, z: car.z }, crates);
    }
    if (isRamming) return goTo(car, otherCar, []);
    const crate = crates.find(({ id }) => id === target);
    if (!crate) return idle;
    const ahead = (crate.x - car.x) * -side;
    const aside = crate.z + error - car.z;
    const straight = { ...idle, x: -side };
    if (Math.abs(aside) < 0.4 && ahead > 1.1) {
      const fork = placeOn(car, forklift.fork.ahead);
      const missing = Math.hypot(crate.x - fork.x, crate.z - fork.z);
      if (missing > forklift.fork.reach - 0.3) return straight;
      // Whoever works the fork should have reacted by now.
      if (++waitedSteps < longestWait) return idle;
      error = waitedSteps = 0;
      return { ...idle, x: side };
    }
    // Too close to get in line with it, so back first.
    if (ahead < 2.1) return { ...idle, x: side, z: Math.sign(aside) };
    const before = { x: crate.x + side * 2.5, z: crate.z + error };
    return goTo(
      car,
      before,
      crates.filter(({ id }) => id !== crate.id),
    );
  }

  return (situation, step) => {
    if (step >= thinksAgainAt) {
      const { pause } = weakness;
      thinksAgainAt = step + drawInteger(random, pause - 6, pause + 6);
      decide(situation);
    }
    return free(findWish(situation), situation.car, step);
  };
};

/** Heads for a place and around everything on the way. */
function goTo(me: Pawn, goal: Place, inTheWay: readonly Place[]): Input {
  const [toX, toZ] = [goal.x - me.x, goal.z - me.z];
  const distance = Math.hypot(toX, toZ);
  if (distance < 0.2) return idle;
  const [wayX, wayZ] = [toX / distance, toZ / distance];
  let [x, z] = [wayX, wayZ];
  for (const thing of inTheWay) {
    const [thingX, thingZ] = [thing.x - me.x, thing.z - me.z];
    const ahead = thingX * wayX + thingZ * wayZ;
    if (ahead < 0 || ahead > 2.6 || ahead > distance + 0.5) continue;
    const beside = thingX * -wayZ + thingZ * wayX;
    const room = 1.25 - Math.abs(beside);
    if (room <= 0) continue;
    const away = beside > 0 ? -1 : 1;
    x += -wayZ * away * room * 1.6;
    z += wayX * away * room * 1.6;
  }
  const length = Math.hypot(x, z) || 1;
  const toKey = (value: number) =>
    Math.abs(value / length) > 0.38 ? Math.sign(value) : 0;
  return { ...idle, x: toKey(x), z: toKey(z) };
}

const createLifter: CreateRole = (yard, team, { reaction }, random) => {
  let wish = 0;
  let actsAt = Infinity;

  return ({ car, crates, load }, step) => {
    const fork = placeOn(car, forklift.fork.ahead);
    const isInReach = crates.some(
      ({ x, z }) =>
        yard.findOwner(x) !== team &&
        Math.hypot(x - fork.x, z - fork.z) < forklift.fork.reach - 0.1,
    );
    const isHome = yard.findOwner(car.x) === team;
    // Up is where the crates come along.
    const next = load === undefined ? (isInReach ? -1 : 0) : isHome ? 1 : 0;
    if (next !== wish) {
      wish = next;
      actsAt = step + drawInteger(random, reaction >> 1, reaction);
    }
    return { ...idle, z: step >= actsAt ? wish : 0 };
  };
};

const createCarrier: CreateRole = (yard, team, weakness, random) => {
  const side = sideOf(team);
  const free = createEscape(random, 26);
  let target: number | undefined;
  let thinksAgainAt = 0;

  return ({ me, car, crates, hands }, step) => {
    const isCarrying = hands[team] !== undefined;
    if (step >= thinksAgainAt) {
      const { pause } = weakness;
      thinksAgainAt = step + drawInteger(random, pause - 6, pause + 6);
      const rate = ({ id, x, z }: Crate) =>
        Math.hypot(x - me.x, z - me.z) -
        (id === target ? 1.5 : 0) +
        // The forklift is already on its way there.
        (Math.hypot(x - car.x, z - car.z) < 3 ? 2 : 0);
      const [best] = findFree(yard, team, crates).toSorted(
        (one, other) => rate(one) - rate(other),
      );
      target = best?.id;
    }
    const crate = crates.find(({ id }) => id === target);
    const goal = isCarrying ? { x: side * (yard.zoneX + 1), z: me.z } : crate;
    if (!goal) return idle;
    const others = crates.filter(({ id }) => id !== target);
    return free(goTo(me, goal, others), me, step);
  };
};
