import {
  counters,
  distanceBetween,
  hatches,
  isComplete,
  lastOrder,
  type LastOrderDetails,
  listMissing,
  type Place,
} from "../../shared/minigames/last-order.ts";
import {
  bodyRadius,
  idle,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a cook human. Times are in steps. */
interface Weaknesses {
  /** So late, it sees where everybody is. */
  reaction: number;
  /** So long, it reads the slip before it runs somewhere else. */
  shortestThought: number;
  longestThought: number;
  /** How likely it shoves in every step in which that brings something. */
  greed: number;
  /** The same if it only hurts somebody else. */
  malice: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 12,
    shortestThought: 12,
    longestThought: 34,
    greed: 0.05,
    malice: 0.01,
  },
  AVERAGE: {
    reaction: 9,
    shortestThought: 6,
    longestThought: 20,
    greed: 0.12,
    malice: 0.02,
  },
  STRONG: {
    reaction: 6,
    shortestThought: 2,
    longestThought: 9,
    greed: 0.28,
    malice: 0.03,
  },
};

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.7;
/** Compared to a counter, somebody else is a bit further away: they run. */
const chaseCost = 1.6;
/** Nobody chases the same idea forever. */
const longestPlan = 1.6 * stepsPerSecond;
const tolerance = 0.12;

/** Plays Letzte Bestellung with nothing but the keys a player has. */
export function createLastOrderBot(
  read: () => LastOrderDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  const memory: (readonly Pawn[])[] = [];
  let plan: { goal: Place; victim?: number; until: number } | undefined;
  let wasMissing = "";
  let thinksUntil = 0;

  /** Everything it could go for now, and how far away that is. */
  function listOptions(me: Pawn, seen: readonly Pawn[]) {
    const details = read();
    const missing = listMissing(details, position);
    const whim = () => 1.4 * random();
    if (isComplete(details, position)) {
      return hatches.map((goal) => ({
        goal,
        victim: undefined,
        cost: distanceBetween(me, goal) + whim(),
      }));
    }
    const fromCounters = missing
      .filter((kind) => (details.stock[kind] ?? 0) > 0)
      .map((kind) => {
        const goal = standBefore(counters[kind] as Place, me);
        const cost = distanceBetween(me, goal) + whim();
        return { goal, victim: undefined, cost };
      });
    const fromFloor = details.loose
      .filter(({ kind }) => missing.includes(kind))
      .map((goal) => ({
        goal,
        victim: undefined,
        cost: distanceBetween(me, goal) + whim(),
      }));
    const fromOthers = seen.flatMap((other, victim) => {
      const plate = details.plates[victim] ?? [];
      const isWorthIt =
        victim !== position && plate.some((kind) => missing.includes(kind));
      const cost = distanceBetween(me, other) * chaseCost + 1 + whim();
      return isWorthIt ? [{ goal: other, victim, cost }] : [];
    });
    return [...fromCounters, ...fromFloor, ...fromOthers];
  }

  /** Whoever stands there right now and has something. */
  function findVictim(me: Pawn, seen: readonly Pawn[]): Pawn | undefined {
    if (me.shoveCoolDownSteps > 0) return undefined;
    const details = read();
    const missing = listMissing(details, position);
    return seen.find((other, victim) => {
      const plate = details.plates[victim] ?? [];
      if (victim === position || plate.length === 0) return false;
      if (distanceBetween(me, other) > shoveRange) return false;
      const isUseful = plate.some((kind) => missing.includes(kind));
      return random() < (isUseful ? weakness.greed : weakness.malice);
    });
  }

  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > weakness.reaction + 1) memory.shift();
    const me = pawns[position];
    const seen = memory[0];
    if (!me || !seen || me.staggerSteps > 0) return idle;
    const victim = findVictim(me, seen);
    if (victim) return { ...steer(me, victim, 0), shove: true };
    const missing = listMissing(read(), position).join();
    if (missing !== wasMissing) {
      // Something changed, and that takes a moment to sink in.
      wasMissing = missing;
      plan = undefined;
      const { shortestThought, longestThought } = weakness;
      thinksUntil = step + drawInteger(random, shortestThought, longestThought);
    }
    if (plan && step > plan.until) plan = undefined;
    if (!plan && step >= thinksUntil) {
      const [best] = listOptions(me, seen).toSorted(
        (one, other) => one.cost - other.cost,
      );
      if (best) plan = { ...best, until: step + longestPlan };
    }
    if (!plan) return idle;
    const goal =
      plan.victim === undefined ? plan.goal : (seen[plan.victim] as Pawn);
    return walkAround(me, goal);
  };
}

/** In front of a counter, or behind it if that is closer. */
function standBefore({ x, z }: Place, me: Place): Place {
  const { halfDepth } = lastOrder.counter;
  const isBehind = me.z < z && z > 0;
  const side = isBehind ? -1 : 1;
  const besides = Math.min(x + 0.6, Math.max(x - 0.6, me.x));
  return { x: besides, z: z + side * (halfDepth + bodyRadius + 0.1) };
}

/** Both counters in the middle of the room are in everybody's way. */
function walkAround(me: Pawn, goal: Place): Input {
  const { halfWidth, halfDepth } = lastOrder.counter;
  const wide = halfWidth + bodyRadius + 0.05;
  const deep = halfDepth + bodyRadius;
  for (const { x, z } of counters.slice(4)) {
    const isAcross = (me.z - z) * (goal.z - z) < 0;
    const isBeside = Math.abs(me.x - x) < wide && Math.abs(goal.x - x) < 1.6;
    if (!isAcross || !isBeside || Math.abs(me.z - z) > deep + 0.8) continue;
    const side = goal.x > x ? 1 : -1;
    return {
      ...idle,
      ...steer(me, { x: x + side * (wide + 0.3), z: me.z }, 0),
    };
  }
  return { ...idle, ...steer(me, goal, tolerance) };
}

/** The keys that lead closest to a goal, which are one of eight directions. */
function steer(me: Place, goal: Place, near: number): Input {
  const x = goal.x - me.x;
  const z = goal.z - me.z;
  const length = Math.hypot(x, z);
  if (length <= near) return idle;
  return {
    ...idle,
    x: Math.round(x / length) + 0,
    z: Math.round(z / length) + 0,
  };
}
