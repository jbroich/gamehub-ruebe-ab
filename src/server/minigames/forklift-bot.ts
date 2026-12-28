import {
  findOwner,
  findRole,
  forklift,
  sideOf,
  type Crate,
  type CrateYard,
  type YardState,
} from "../../shared/minigames/forklift.ts";
import { idle, type Input, type Pawn } from "../../shared/movement.ts";
import { drawInteger, type Random } from "../../shared/random.ts";
import { placeOn, speedsOf } from "../../shared/vehicle.ts";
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
  /** So far behind the line it puts the loot, where it is harder to steal. */
  readonly depth: number;
  /**
   * So many meters it drives further for a crate of the others. Whoever takes one
   * of those has more, and the others have less.
   */
  readonly malice: number;
  /** From this distance, it takes somebody on foot seriously. */
  readonly caution: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    pause: 40,
    reaction: 26,
    sloppiness: 0.5,
    aggression: 0.15,
    depth: 0.35,
    malice: 0,
    caution: 1.8,
  },
  AVERAGE: {
    pause: 24,
    reaction: 13,
    sloppiness: 0.32,
    aggression: 0.35,
    depth: 0.6,
    malice: 2.5,
    caution: 2.8,
  },
  STRONG: {
    pause: 13,
    reaction: 5,
    sloppiness: 0.15,
    aggression: 0.45,
    depth: 0.8,
    malice: 6,
    caution: 3.8,
  },
};

interface Place {
  readonly x: number;
  readonly z: number;
}

/** Everything a member of a crew has to know, seen from its own side. */
interface Situation extends YardState {
  readonly me: Pawn;
  readonly car: Pawn;
  readonly otherCar: Pawn;
  readonly height: number;
  readonly load: number | undefined;
  readonly otherLoad: number | undefined;
  /** Where a crate hangs or would hang. */
  readonly fork: Place;
  /** Whoever of the others is on foot, with three in a team. */
  readonly otherGuard: Pawn | undefined;
}

/** Does its part of the work with nothing but the keys a player has. */
export function createForkliftBot(
  yard: CrateYard,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { team, role } = findRole(yard.details, position);
  const weakness = weaknesses[strength];
  const think = {
    DRIVER: createDriver,
    LIFTER: createLifter,
    GUARD: createGuard,
  }[role](team, weakness, random);

  function look(pawns: readonly Pawn[]): Situation | undefined {
    const { crews } = yard.details;
    const [car, otherCar] = [team, 1 - team].map(
      (number) => pawns[crews[number]?.[0] ?? -1],
    );
    const me = pawns[position];
    const state = yard.readState(pawns);
    const [own, other] = [state.forks[team], state.forks[1 - team]];
    if (!me || !car || !otherCar || !own || !other) return undefined;
    const fork = placeOn(car, forklift.fork.ahead);
    const { height, load } = own;
    const otherLoad = other.load;
    const otherGuard = pawns[crews[1 - team]?.[2] ?? -1];
    return {
      ...state,
      me,
      car,
      otherCar,
      height,
      load,
      otherLoad,
      fork,
      otherGuard,
    };
  }

  return (pawns, step) => {
    const situation = look(pawns);
    return situation ? think(situation, step) : idle;
  };
}

type Think = (situation: Situation, step: number) => Input;
type CreateRole = (team: number, weakness: Weaknesses, random: Random) => Think;

/** Crates that nobody would have to dig out first. */
function findFree(crates: readonly Crate[]): Crate[] {
  return crates.filter(
    ({ id, x, z, level }) =>
      !crates.some(
        (other) =>
          other.id !== id &&
          other.level > level &&
          Math.hypot(other.x - x, other.z - z) < 0.3,
      ),
  );
}

const createDriver: CreateRole = (team, weakness, random) => {
  const side = sideOf(team);
  let target: number | undefined;
  let error = 0;
  let homeZ = 0;
  let thinksAgainAt = 0;
  let isRamming = false;
  let stuckSteps = 0;
  let freesItselfUntil = 0;
  let escape: Input = idle;
  let isBackingOff = false;

  function decide({ crates, car, load, otherCar, otherLoad }: Situation): void {
    error = weakness.sloppiness * (2 * random() - 1);
    const distance = Math.hypot(otherCar.x - car.x, otherCar.z - car.z);
    isRamming =
      load === undefined &&
      otherLoad !== undefined &&
      distance < 6 &&
      random() < weakness.aggression;
    const rate = ({ id, x, z, level }: Crate) =>
      Math.abs(x - car.x) +
      1.6 * Math.abs(z - car.z) +
      (level > 0 ? 1.5 : 0) +
      (findOwner(x) === undefined ? weakness.malice : 0) +
      // Whoever changes their mind all the time gets nothing.
      (id === target ? -2.5 : 0) +
      (Math.abs(x) > 7.5 ? 1 : 0);
    const [best] = findFree(crates)
      .filter(({ x }) => findOwner(x) !== team)
      .toSorted((one, other) => rate(one) - rate(other));
    target = best?.id;
    if (load === undefined) return;
    const isTaken = (z: number) =>
      crates.some(
        (crate) =>
          Math.abs(crate.x - side * 4.8) < 1.4 && Math.abs(crate.z - z) < 1,
      );
    const places = [-3.4, -1.7, 0, 1.7, 3.4].toSorted(
      (one, other) => Math.abs(one - car.z) - Math.abs(other - car.z),
    );
    homeZ = places.find((z) => !isTaken(z)) ?? car.z;
  }

  return (situation, step) => {
    const { car, crates, load, otherCar } = situation;
    if (step >= thinksAgainAt) {
      const { pause } = weakness;
      thinksAgainAt = step + drawInteger(random, pause - 6, pause + 6);
      decide(situation);
    }
    if (step < freesItselfUntil) return escape;
    const wish = findWish(situation);
    const isStill = Math.abs(speedsOf(car).ahead) < 0.25;
    const isWaiting = wish.x === 0 && wish.z === 0;
    stuckSteps = isStill && !isWaiting ? stuckSteps + 1 : 0;
    if (stuckSteps > 24 + weakness.reaction) {
      stuckSteps = 0;
      freesItselfUntil = step + drawInteger(random, 12, 24);
      escape = {
        ...idle,
        x: car.facingX > 0 ? -1 : 1,
        z: car.z > 0 ? -1 : 1,
      };
    }
    return wish;

    function findWish(now: Situation): Input {
      if (load !== undefined) {
        const others = crates.filter((crate) => crate.level === 0);
        if (
          Math.abs(now.fork.x) > forklift.zoneX + weakness.depth &&
          now.fork.x * side > 0
        ) {
          return idle;
        }
        return goTo(car, { x: side * 7.6, z: homeZ }, others);
      }
      if (isRamming && now.otherLoad !== undefined) {
        return goTo(car, otherCar, []);
      }
      const crate = crates.find(({ id }) => id === target);
      if (!crate) return idle;
      const bottom = crate.level * forklift.crate.height;
      const isTooHigh = now.height - bottom > forklift.fork.pocket - 0.04;
      const isClose = Math.abs(crate.x - car.x) < 2.9;
      // The fork first has to get down, and next to the crate it cannot.
      if (isTooHigh && isClose) return { ...idle, x: side };
      return approachCrate(car, crate, crates);
    }
  };

  /** From the own side, straight ahead, or the fork does not fit below it. */
  function approachCrate(
    car: Pawn,
    crate: Crate,
    crates: readonly Crate[],
  ): Input {
    const forward = -side;
    const ahead = (crate.x - car.x) * forward;
    const aside = crate.z + error - car.z;
    const isAligned = Math.abs(aside) < 0.34 && Math.abs(car.facingZ) < 0.35;
    if (ahead > 3.4 || isAligned) isBackingOff = false;
    else if (ahead < 2.3 && Math.abs(aside) > 0.5) isBackingOff = true;
    if (isBackingOff) return { ...idle, x: -forward };
    const others = crates.filter(
      ({ id, level, x, z }) =>
        id !== crate.id &&
        level === 0 &&
        Math.hypot(x - crate.x, z - crate.z) > 0.3,
    );
    if (ahead < 3.2) {
      const isThere = ahead < forklift.fork.ahead - 0.02;
      return {
        ...idle,
        x: isThere ? 0 : forward,
        z: Math.abs(aside) > 0.22 && !isThere ? Math.sign(aside) : 0,
      };
    }
    return goTo(car, { x: crate.x - forward * 3, z: crate.z + error }, others);
  }
};

/** Heads for a place and around everything on the way. */
function goTo(car: Pawn, goal: Place, inTheWay: readonly Place[]): Input {
  let [x, z] = [goal.x - car.x, goal.z - car.z];
  const distance = Math.hypot(x, z);
  if (distance < 0.25) return idle;
  [x, z] = [x / distance, z / distance];
  const [wayX, wayZ] = [x, z];
  for (const thing of inTheWay) {
    const [toX, toZ] = [thing.x - car.x, thing.z - car.z];
    const ahead = toX * wayX + toZ * wayZ;
    if (ahead < 0 || ahead > 3 || ahead > distance + 0.5) continue;
    const beside = toX * -wayZ + toZ * wayX;
    const room = 1.35 - Math.abs(beside);
    if (room <= 0) continue;
    const away = beside > 0 ? -1 : 1;
    x += -wayZ * away * room * 1.5;
    z += wayX * away * room * 1.5;
  }
  const length = Math.hypot(x, z) || 1;
  const toKey = (value: number) =>
    Math.abs(value / length) > 0.36 ? Math.sign(value) : 0;
  return { ...idle, x: toKey(x), z: toKey(z) };
}

const createLifter: CreateRole = (team, weakness, random) => {
  const side = sideOf(team);
  const up: Input = { ...idle, z: -1 };
  const down: Input = { ...idle, z: 1 };
  let reactsAt = 0;
  let wish: Input = idle;

  function decide(situation: Situation): Input {
    const { crates, car, fork, height, load, otherGuard } = situation;
    const speed = Math.abs(speedsOf(car).ahead);
    if (load !== undefined) {
      const isHome = fork.x * side > forklift.zoneX + 0.3;
      if (isHome && speed < 3) return down;
      // High up, nobody on foot gets to it.
      const isInDanger =
        otherGuard !== undefined &&
        Math.hypot(otherGuard.x - fork.x, otherGuard.z - fork.z) <
          weakness.caution;
      const lowest = isInDanger ? forklift.guard.highest + 0.1 : 0.36;
      if (height < lowest) return up;
      // Further down only once there is nothing below it anymore.
      const isAboveCrate = crates.some(
        ({ x, z }) => Math.hypot(x - fork.x, z - fork.z) < 1.3,
      );
      return height > lowest + 0.3 && !isAboveCrate ? down : idle;
    }
    const [next] = findFree(crates)
      .filter(({ x }) => findOwner(x) !== team)
      .map((crate) => ({
        ...crate,
        distance: Math.hypot(crate.x - fork.x, crate.z - fork.z),
      }))
      .toSorted((one, other) => one.distance - other.distance);
    const bottom = (next?.level ?? 0) * forklift.crate.height;
    if (!next || next.distance > 3.2) return height > 0.02 ? down : idle;
    const gap = height - bottom;
    const isBelow = next.distance < forklift.fork.reach - 0.1;
    if (isBelow && gap >= -0.01 && gap < forklift.fork.pocket - 0.06) return up;
    if (bottom === 0) return height > 0.02 ? down : idle;
    if (gap < 0.03) return up;
    return gap > 0.2 ? down : idle;
  }

  return (situation, step) => {
    const next = decide(situation);
    if (next.z === wish.z) reactsAt = step + drawReaction();
    // Whoever just let go of a key does not need any time for that.
    else if (step >= reactsAt || next.z === 0) wish = next;
    return wish;
  };

  function drawReaction(): number {
    const { reaction } = weakness;
    return drawInteger(random, Math.ceil(reaction / 2), reaction);
  }
};

const createGuard: CreateRole = (team, weakness, random) => {
  const side = sideOf(team);
  let shovesAt = Infinity;

  return ({ me, otherCar, otherLoad, crates }, step) => {
    const prey = placeOn(otherCar, forklift.fork.ahead);
    const distance = Math.hypot(prey.x - me.x, prey.z - me.z);
    const isThief = otherLoad !== undefined;
    if (isThief && distance < 1.5 && me.shoveCoolDownSteps === 0) {
      if (shovesAt === Infinity) {
        shovesAt = step + drawInteger(random, 0, weakness.reaction);
      }
      const isNow = step >= shovesAt;
      if (isNow) shovesAt = Infinity;
      return { ...towards(me, prey), shove: isNow };
    }
    shovesAt = Infinity;
    // Without a crate, it only waits next to its own ones.
    const isClose = otherCar.x * side > -2.5;
    const goal =
      isThief || isClose
        ? { x: prey.x + side * 0.9, z: prey.z }
        : { x: side * 4.6, z: otherCar.z * 0.7 };
    const isBlocked = crates.some(
      ({ x, z }) =>
        Math.hypot(x - me.x, z - me.z) < 1.15 &&
        (x - me.x) * (goal.x - me.x) + (z - me.z) * (goal.z - me.z) > 0,
    );
    const input = towards(me, goal);
    const isWalking = input.x !== 0 || input.z !== 0;
    return { ...input, jump: isBlocked && isWalking };
  };
};

function towards(me: Pawn, goal: Place): Input {
  const [x, z] = [goal.x - me.x, goal.z - me.z];
  const toKey = (value: number) =>
    Math.abs(value) > 0.3 ? Math.sign(value) : 0;
  return { ...idle, x: toKey(x), z: toKey(z) };
}
