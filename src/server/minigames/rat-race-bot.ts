import {
  noseLength,
  ratRace,
  readRat,
  type Rubbish,
  type Yard,
} from "../../shared/minigames/rat-race.ts";
import { idle, type Pawn } from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** How far it looks ahead, in meters. */
  readonly sight: number;
  /** So often, in steps, it thinks again about where to run. */
  readonly pause: number;
  /** The share of rubbish and food it does not notice. */
  readonly overlooked: number;
  /** It jumps up to this much too early or too late, in meters. */
  readonly jumpError: number;
  /** So many steps between two kicks while its rat eats. */
  readonly kickPause: number;
  /** How likely it uses a chance to bite, in every step. */
  readonly aggression: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    sight: 7,
    pause: 13,
    overlooked: 0.2,
    jumpError: 1,
    kickPause: 11,
    aggression: 0.02,
  },
  AVERAGE: {
    sight: 9,
    pause: 9,
    overlooked: 0.12,
    jumpError: 0.75,
    kickPause: 8,
    aggression: 0.035,
  },
  STRONG: {
    sight: 11,
    pause: 6,
    overlooked: 0.05,
    jumpError: 0.45,
    kickPause: 6,
    aggression: 0.05,
  },
};

/** From the nose to the thing, a jump is best there. */
const bestJump = 1.15;
const bodyWidth = 0.5;
/** Where a bot can imagine to run. */
const lanes = Array.from({ length: 9 }, (_, index) => (index - 4) * 0.88);
/** What it costs to run there, compared to a meter to the side. */
const costs = { BIN: 30, BAG: 1.6, FENCE: 0, FOOD: 6, GREASE: 1.2, RAT: 1.5 };

/** Rides a rat with nothing but the keys a player has. */
export function createRatRaceBot(
  yard: Yard,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  /** What it did not notice, or how badly it is going to jump over it. */
  const errors = new Map<string, number | undefined>();
  let goalZ = 0;
  let thinksAgainAt = 0;
  let kicksAgainAt = 0;

  /** Undefined for whatever it overlooks. Decides that only once. */
  function errorFor(key: string): number | undefined {
    if (!errors.has(key)) {
      const isOverlooked = random() < weakness.overlooked;
      const error = weakness.jumpError * (random() + random() - 1);
      errors.set(key, isOverlooked ? undefined : error);
    }
    return errors.get(key);
  }

  function chooseLane(me: Pawn, others: readonly Pawn[]): number {
    const { sight } = weakness;
    const things = yard
      .rubbishBetween(me.x, me.x + sight)
      .filter(({ id }) => errorFor(`rubbish ${id}`) !== undefined);
    const spots = yard.spots.filter(
      ({ id, x }) =>
        x > me.x &&
        x < me.x + sight &&
        id !== readRat(me).knownFood &&
        errorFor(`spot ${id}`) !== undefined,
    );
    const rate = (z: number) => {
      let cost = Math.abs(z - me.z) + 0.05 * Math.abs(z);
      for (const thing of things) {
        const distance = Math.abs(thing.z - z);
        if (distance < thing.halfDepth + bodyWidth) cost += costs[thing.kind];
      }
      for (const { kind, z: place } of spots) {
        const reach =
          kind === "FOOD" ? ratRace.food.mouth : ratRace.grease.radius;
        if (Math.abs(place - z) < reach) cost += costs[kind];
      }
      for (const other of others) {
        const ahead = other.x - me.x;
        const isInTheWay = ahead > 0.5 && ahead < 3;
        if (isInTheWay && Math.abs(other.z - z) < 1) cost += costs.RAT;
      }
      return cost;
    };
    return lanes.reduce((best, lane) =>
      rate(lane) < rate(best) ? lane : best,
    );
  }

  function wantsToJump(me: Pawn): boolean {
    const next = findNext(yard, me);
    if (!next || next.height > 1) return false;
    const error = errorFor(`rubbish ${next.id}`);
    if (error === undefined) return false;
    const gap = next.x - next.halfWidth - me.x - noseLength;
    return gap < bestJump + error;
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me) return idle;
    const rat = readRat(me);
    if (rat.appetite > 0) {
      const isKick = step >= kicksAgainAt;
      if (isKick) {
        const { kickPause } = weakness;
        kicksAgainAt = step + drawInteger(random, kickPause - 2, kickPause + 3);
      }
      return { ...idle, jump: isKick };
    }
    const others = pawns.filter((_, other) => other !== position);
    // Nobody overlooks what their rat has its nose against.
    const wall = findNext(yard, me);
    const isStuck = me.velocityX < 1 && wall && wall.x - me.x < 1.6;
    if (isStuck) errors.set(`rubbish ${wall.id}`, 0);
    if (step >= thinksAgainAt) {
      const { pause } = weakness;
      thinksAgainAt = step + drawInteger(random, pause - 3, pause + 3);
      goalZ = chooseLane(me, others);
    }
    const missing = goalZ - me.z;
    const hasPrey = others.some((other) => isPrey(yard, me, other));
    return {
      x: 0,
      z: Math.abs(missing) < 0.22 ? 0 : Math.sign(missing),
      jump: me.y === 0 && wantsToJump(me),
      shove: hasPrey && random() < weakness.aggression,
    };
  };
}

function findNext(yard: Yard, me: Pawn): Rubbish | undefined {
  return yard
    .rubbishBetween(me.x, me.x + 5)
    .filter(({ z, halfDepth }) => Math.abs(z - me.z) < halfDepth + bodyWidth)
    .toSorted((one, other) => one.x - other.x)[0];
}

/** Whoever is bitten in front of rubbish most likely ends up in it. */
function isPrey(yard: Yard, me: Pawn, other: Pawn): boolean {
  const { x, z } = other;
  const distance = Math.hypot(x - me.x, z - me.z);
  if (distance > ratRace.bite.reach || x < me.x - 0.3) return false;
  const isFree = readRat(other).madness === 0 && readRat(other).place === 0;
  return isFree && yard.rubbishBetween(x + 1.5, x + 8).length > 0;
}
