import {
  findJob,
  getaway,
  vanLength,
  wayOf,
  type Ballast,
  type Road,
} from "../../shared/minigames/getaway.ts";
import { idle, type Input, type Pawn } from "../../shared/movement.ts";
import { drawInteger, type Random } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How far it looks ahead, in meters. */
  readonly sight: number;
  /** So often it thinks again about where to drive. */
  readonly pause: number;
  /** So long it takes until it notices what somebody threw. */
  readonly reaction: number;
  /** How likely it uses a good moment to throw, in every step. */
  readonly eagerness: number;
  /** The share of chances to push the other van aside that it uses. */
  readonly aggression: number;
  /** How far beside its goal it drives, in meters. */
  readonly sloppiness: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    sight: 17,
    pause: 14,
    reaction: 13,
    eagerness: 0.05,
    aggression: 0.12,
    sloppiness: 0.6,
  },
  AVERAGE: {
    sight: 21,
    pause: 10,
    reaction: 9,
    eagerness: 0.08,
    aggression: 0.2,
    sloppiness: 0.4,
  },
  STRONG: {
    sight: 25,
    pause: 7,
    reaction: 6,
    eagerness: 0.13,
    aggression: 0.28,
    sloppiness: 0.25,
  },
};

/** Where a van can imagine to drive. */
const goals = Array.from({ length: 11 }, (_, index) => (index - 5) * 0.78);
const halfVan = 0.92;

interface Situation {
  readonly van: Pawn;
  readonly other: Pawn;
  readonly ballast: readonly Ballast[];
  readonly step: number;
  readonly pawns: readonly Pawn[];
}

type Think = (situation: Situation) => Input;
type CreateJob = (
  road: Road,
  team: number,
  weakness: Weaknesses,
  random: Random,
) => Think;

/** Does its part of the work with nothing but the keys a player has. */
export function createGetawayBot(
  road: Road,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { team, job } = findJob(road.details, position);
  const weakness = weaknesses[strength];
  const create = {
    DRIVER: createDriver,
    THROWER: createThrower,
    SWEEPER: createSweeper,
  }[job];
  const think = create(road, team, weakness, random);
  return (pawns, step) => {
    const [van, other] = [team, 1 - team].map(
      (number) => pawns[road.details.crews[number]?.[0] ?? -1],
    );
    if (!van || !other) return idle;
    // Nobody sees at once what has just been thrown.
    const ballast = road
      .readBallast(pawns, step)
      .filter(({ age }) => age >= weakness.reaction);
    return think({ van, other, ballast, step, pawns });
  };
}

const createDriver: CreateJob = (road, _, weakness, random) => {
  let goal = 0;
  let thinksAgainAt = 0;

  function choose({ van, other, ballast, pawns }: Situation): number {
    const { sight } = weakness;
    const aheadOf = (z: number) => van.z - vanLength - z;
    const isRamming = random() < weakness.aggression;
    const rate = (x: number) => {
      let cost = 0.5 * Math.abs(x - van.x) + 0.06 * Math.abs(x);
      for (const block of road.readBlocks(pawns)) {
        const way = aheadOf(block.z + block.halfDepth);
        if (way < -2 * block.halfDepth - 3 || way > sight) continue;
        const room = Math.abs(block.x - x) - block.halfWidth - halfVan;
        if (room < 0.15) cost += 30 - way * 0.5;
      }
      for (const item of ballast) {
        const way = aheadOf(item.z);
        if (way < -1 || way > sight * 0.8) continue;
        const room = Math.abs(item.x - x) - getaway.ballast.half - halfVan;
        if (room < 0.1) cost += 9 - way * 0.2;
      }
      // Right behind the other one, it is faster.
      const gap = van.z - other.z;
      const isBehind = gap > 9 && gap < 30;
      if (isBehind && Math.abs(other.x - x) < 1.5) cost -= 1.6;
      // But at some point, it has to get past.
      const isPassing = gap > 2 && gap <= 9;
      if (isPassing && Math.abs(other.x - x) < 2) cost += 5;
      const isBeside = Math.abs(gap) < 4.2;
      const isPush = Math.abs(other.x - x) < 1.9;
      if (isBeside && isPush) cost += isRamming ? -3 : 4;
      return cost;
    };
    const best = goals.reduce((one, x) => (rate(x) < rate(one) ? x : one));
    return best + weakness.sloppiness * (2 * random() - 1);
  }

  return (situation) => {
    const { van, step } = situation;
    if (step >= thinksAgainAt) {
      const { pause } = weakness;
      thinksAgainAt = step + drawInteger(random, pause - 3, pause + 3);
      goal = choose(situation);
    }
    // It takes a moment until the van drives straight ahead again.
    const missing = goal - van.x - van.velocityX * 0.12;
    return { ...idle, x: Math.abs(missing) < 0.3 ? 0 : Math.sign(missing) };
  };
};

const createThrower: CreateJob = (road, team, weakness, random) => {
  return ({ van, other, pawns }) => {
    const { stock } = road.readVan(pawns, team);
    if (stock === 0) return idle;
    const lead = wayOf(van) - wayOf(other);
    const beside = other.x - van.x;
    const x = Math.abs(beside) < 0.7 ? 0 : Math.sign(beside);
    const isInReach = lead > 4 && lead < 12 && Math.abs(beside) < 2.2;
    // Towards the end, whatever is left only makes the van slower.
    const left = getaway.length - wayOf(van);
    const isTooMuch = lead < 0 && stock * 45 > left;
    const eagerness = isInReach
      ? weakness.eagerness
      : isTooMuch
        ? weakness.eagerness * 0.4
        : 0;
    return { ...idle, x, jump: random() < eagerness };
  };
};

const createSweeper: CreateJob = (_, __, weakness, random) => {
  let sweepsAt = Infinity;

  return ({ van, ballast, step }) => {
    const { ahead, reach, side } = getaway.broom;
    const front = van.z - ahead;
    const [next] = ballast
      .filter(
        ({ x, z }) =>
          front - z > -0.5 && front - z < 14 && Math.abs(x - van.x) < 2,
      )
      .toSorted((one, other) => other.z - one.z);
    if (!next) {
      sweepsAt = Infinity;
      return idle;
    }
    const beside = next.x - van.x;
    const x = Math.abs(beside) < side / 2 ? 0 : Math.sign(beside);
    if (front - next.z > reach + 0.4) return { ...idle, x };
    if (sweepsAt === Infinity) {
      sweepsAt = step + drawInteger(random, 0, weakness.reaction >> 1);
    }
    const isNow = step >= sweepsAt;
    if (isNow) sweepsAt = Infinity;
    return { ...idle, x, jump: isNow };
  };
};
