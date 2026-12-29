import { findDistance, type Place } from "../../shared/minigames/circle.ts";
import {
  findHolder,
  findPotatoOf,
  hasBurst,
  hotPotato,
  landsAt,
  type PotatoYard,
} from "../../shared/minigames/hot-potato.ts";
import { idle, type Input, type Pawn } from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import { BotMemory } from "./bot-memory.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";
import { WayFinder } from "./way-finder.ts";

/** What makes a bot human. Times are in steps, lengths in meters. */
interface Weaknesses {
  readonly reaction: number;
  /** It runs once somebody with a potato is this close. */
  readonly alarm: number;
  /** How likely it shoves in every step in which that would hit somebody. */
  readonly grip: number;
  /** How likely it runs somewhere else than it wants, whenever it decides. */
  readonly slip: number;
  /** So long it keeps running into the same direction. */
  readonly decides: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { reaction: 13, alarm: 3, grip: 0.05, slip: 0.24, decides: 9 },
  AVERAGE: { reaction: 8, alarm: 4, grip: 0.13, slip: 0.09, decides: 6 },
  STRONG: { reaction: 6, alarm: 5, grip: 0.24, slip: 0.04, decides: 4 },
};

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.65;
/** So far ahead it looks for a way out. */
const lookAhead = 1.7;
/** Closer than that to a wall, there is soon no way out anymore. */
const wallRespect = 1.6;
/** So close, nobody looks for a way around anything. */
const closeBy = 1.9;

const directions: readonly Place[] = [-1, 0, 1]
  .flatMap((x) => [-1, 0, 1].map((z) => ({ x, z })))
  .filter(({ x, z }) => x !== 0 || z !== 0);

/** Yards of the same size are all alike, and working out the ways takes time. */
const knownWays = new Map<number, WayFinder>();

function findWays({ plan }: PotatoYard): WayFinder {
  const known = knownWays.get(plan.halfWidth);
  const ways = known ?? new WayFinder(plan, plan.obstacles);
  if (!known) knownWays.set(plan.halfWidth, ways);
  return ways;
}

/** Plays Heiße Knolle with nothing but the keys a player has. */
export function createHotPotatoBot(
  yard: PotatoYard,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  const memory = new BotMemory(weakness.reaction);
  const { halfWidth, halfDepth, obstacles } = yard.plan;
  const ways = findWays(yard);
  let current: { until: number; way: Place } | undefined;
  let prey: number | undefined;

  function chase(me: Pawn, seen: readonly Pawn[], step: number): Input {
    const rate = (index: number) =>
      ways.distanceTo(me, seen[index] as Pawn) - (index === prey ? 1 : 0);
    const free = [...seen.keys()].filter(
      (index) =>
        index !== position &&
        seen[index]?.y === 0 &&
        !findPotatoOf(yard.details, index, step),
    );
    prey = free.toSorted((one, other) => rate(one) - rate(other))[0];
    const target = seen[prey ?? -1];
    if (!target) return idle;
    const distance = findDistance(me, target);
    const isAble = me.shoveCoolDownSteps === 0 && distance < shoveRange;
    const shove = isAble && random() < weakness.grip;
    const straight = {
      x: (target.x - me.x) / (distance || 1),
      z: (target.z - me.z) / (distance || 1),
    };
    if (shove) return { ...press(straight), shove: true };
    const isClose = distance < closeBy;
    return press(isClose ? straight : (ways.directionTo(target, me) ?? idle));
  }

  /** Where nobody with a potato gets to so soon. */
  function flee(
    me: Pawn,
    seen: readonly Pawn[],
    hunters: readonly number[],
  ): Place {
    const rate = (way: Place): number => {
      const length = Math.hypot(way.x, way.z);
      const place = {
        x: me.x + (way.x / length) * lookAhead,
        z: me.z + (way.z / length) * lookAhead,
      };
      const isBlocked = obstacles.some(
        (one) =>
          Math.abs(place.x - one.x) < one.halfWidth + 0.5 &&
          Math.abs(place.z - one.z) < one.halfDepth + 0.5,
      );
      const air = Math.min(
        halfWidth - Math.abs(place.x),
        halfDepth - Math.abs(place.z),
      );
      const danger = Math.min(
        ...hunters.map((hunter) =>
          ways.distanceTo(place, seen[hunter] as Pawn),
        ),
      );
      const crowd = seen.filter(
        (pawn, index) => index !== position && findDistance(pawn, place) < 1.2,
      ).length;
      return (
        Math.min(danger, 7) -
        Math.max(0, wallRespect - air) * 1.5 -
        crowd * 0.8 -
        (isBlocked ? 5 : 0)
      );
    };
    return directions.reduce((best, way) =>
      rate(way) > rate(best) ? way : best,
    );
  }

  function decide(me: Pawn, seen: readonly Pawn[], step: number): Place {
    const seenStep = step - weakness.reaction;
    const hunters = yard.details.potatoes.flatMap((potato) => {
      if (hasBurst(potato, seenStep)) return [];
      const holder = findHolder(potato, seenStep) ?? potato.passes[0]?.to;
      const isComing = step > landsAt(potato) - hotPotato.flySteps;
      return holder === undefined || holder === position || !isComing
        ? []
        : [holder];
    });
    const isInDanger = hunters.some(
      (hunter) => ways.distanceTo(me, seen[hunter] as Pawn) < weakness.alarm,
    );
    if (!isInDanger) {
      // Whoever stands at a wall comes back a bit, as long as there is time.
      const isAtWall =
        halfWidth - Math.abs(me.x) < 1.3 || halfDepth - Math.abs(me.z) < 1.1;
      return isAtWall && hunters.length === 0 ? { x: -me.x, z: -me.z } : idle;
    }
    if (random() < weakness.slip) {
      return directions[Math.floor(random() * directions.length)] ?? idle;
    }
    return flee(me, seen, hunters);
  }

  return (pawns, step) => {
    const seen = memory.look(pawns);
    const me = pawns[position];
    if (!me || me.staggerSteps > 0) return idle;
    const own = findPotatoOf(yard.details, position, step);
    if (own) {
      current = undefined;
      return chase(me, seen, step);
    }
    if (!current || step >= current.until) {
      const until = step + weakness.decides * (0.7 + 0.6 * random());
      current = { until, way: decide(me, seen, step) };
    }
    return press(current.way);
  };
}

/** The keys that lead into a direction. */
function press({ x, z }: Place): Input {
  const length = Math.hypot(x, z);
  const direction = (value: number) =>
    Math.abs(value) < 0.38 * length ? 0 : Math.sign(value);
  return { ...idle, x: direction(x), z: direction(z) };
}
