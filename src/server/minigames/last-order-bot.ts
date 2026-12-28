import {
  distanceBetween,
  hasLid,
  lastOrder,
  type LastOrderDetails,
  listMissing,
  type Place,
  planKitchen,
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
  /** So late, it sees where everybody is and what they have. */
  reaction: number;
  /** So long, it looks at its slip before it runs somewhere else. */
  shortestThought: number;
  longestThought: number;
  /** How many meters further away something may be without it noticing. */
  whim: number;
  /** How likely it helps itself to somebody else's order, if that is closer. */
  nerve: number;
  /** How likely it shoves in every step in which somebody is close enough. */
  temper: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 13,
    shortestThought: 14,
    longestThought: 36,
    whim: 4,
    nerve: 0.15,
    temper: 0.01,
  },
  AVERAGE: {
    reaction: 10,
    shortestThought: 10,
    longestThought: 26,
    whim: 2.5,
    nerve: 0.25,
    temper: 0.03,
  },
  STRONG: {
    reaction: 6,
    shortestThought: 2,
    longestThought: 10,
    whim: 0.8,
    nerve: 0.6,
    temper: 0.08,
  },
};

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.7;
/** Nobody chases the same idea forever. */
const longestPlan = 2.5 * stepsPerSecond;
const tolerance = 0.12;

/** Plays Letzte Bestellung with nothing but the keys a player has. */
export function createLastOrderBot(
  read: () => LastOrderDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  const memory: { pawns: readonly Pawn[]; details: LastOrderDetails }[] = [];
  const kitchen = planKitchen(read().figureCount);
  let plan: { goal: Place; until: number } | undefined;
  let known = "";
  let thinksUntil = 0;

  /** Everything it could go for now, and how far away that is. */
  function listOptions(me: Pawn, details: LastOrderDetails, step: number) {
    const missing = listMissing(details, position);
    const costOf = (goal: Place) =>
      distanceBetween(me, goal) + weakness.whim * random();
    const fromCrates = missing.map((kind) => standAtCrate(kind, me));
    const fromFloor = details.loose.filter(({ kind }) =>
      missing.includes(kind),
    );
    const fromOthers = kitchen.counters.flatMap(({ x }, victim) => {
      const plate = details.served[victim] ?? [];
      const isWorthIt =
        victim !== position &&
        !hasLid(details, victim, step) &&
        plate.some((kind) => missing.includes(kind));
      if (!isWorthIt || random() > weakness.nerve) return [];
      return [{ x, z: kitchen.halfDepth - bodyRadius }];
    });
    return [...fromCrates, ...fromFloor, ...fromOthers].map((goal) => ({
      goal: { x: goal.x, z: goal.z },
      cost: costOf(goal),
    }));
  }

  function standAtCrate(kind: number, me: Place): Place {
    const crate = kitchen.crates[kind];
    if (!crate) return me;
    const aside = lastOrder.crate.halfWidth * 0.8;
    const near = (value: number, middle: number) =>
      Math.min(middle + aside, Math.max(middle - aside, value));
    if (crate.wall === "BACK") {
      return { x: near(me.x, crate.x), z: bodyRadius - kitchen.halfDepth };
    }
    const side = crate.wall === "LEFT" ? -1 : 1;
    return {
      x: side * (kitchen.halfWidth - bodyRadius),
      z: near(me.z, crate.z),
    };
  }

  /** Whoever carries something, or steals from this one, and is right there. */
  function findVictim(
    me: Pawn,
    pawns: readonly Pawn[],
    { carried, thefts }: LastOrderDetails,
  ): Pawn | undefined {
    if (me.shoveCoolDownSteps > 0) return undefined;
    return pawns.find(
      (other, victim) =>
        victim !== position &&
        ((carried[victim] ?? null) !== null ||
          thefts[victim]?.victim === position) &&
        distanceBetween(me, other) < shoveRange &&
        random() < weakness.temper,
    );
  }

  return (pawns, step) => {
    memory.push({ pawns, details: read() });
    if (memory.length > weakness.reaction + 1) memory.shift();
    const me = pawns[position];
    const seen = memory[0];
    if (!me || !seen || me.staggerSteps > 0) return idle;
    const victim = findVictim(me, seen.pawns, seen.details);
    if (victim) return { ...steer(me, victim, 0), shove: true };
    const kind = seen.details.carried[position] ?? null;
    const news = `${kind}/${listMissing(seen.details, position).join()}`;
    if (news !== known) {
      // Something changed, and that takes a moment to sink in.
      known = news;
      plan = undefined;
      const { shortestThought, longestThought } = weakness;
      const thought = drawInteger(random, shortestThought, longestThought);
      // With something in their hands, everybody knows where to go.
      thinksUntil = step + (kind === null ? thought : Math.round(thought / 4));
    }
    if (step < thinksUntil) return idle;
    if (plan && step > plan.until) plan = undefined;
    if (!plan && kind !== null) {
      const { x } = kitchen.counters[position] ?? me;
      const goal = { x, z: kitchen.halfDepth - bodyRadius };
      plan = { goal, until: step + longestPlan };
    }
    if (!plan) {
      const [best] = listOptions(me, seen.details, step).toSorted(
        (one, other) => one.cost - other.cost,
      );
      if (best) plan = { goal: best.goal, until: step + longestPlan };
    }
    return plan ? { ...idle, ...steer(me, plan.goal, tolerance) } : idle;
  };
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
