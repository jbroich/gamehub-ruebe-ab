import { palletSumo, type Pallet } from "../../shared/minigames/pallet-sumo.ts";
import {
  hasFallen,
  idle,
  stepsPerSecond,
  type Arena,
  type Input,
  type Pawn,
} from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** So many steps late, it notices what the other one does. */
  reaction: number;
  /** How likely it shoves in every step in which that would throw somebody off. */
  aggression: number;
  /** How likely it does so just because it can. That leaves it helpless. */
  impatience: number;
  /** How likely it jumps in every step in which it is about to be thrown off. */
  agility: number;
  /** How often it notices that it stands with its back to the water. */
  attention: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 13,
    aggression: 0.05,
    impatience: 0.035,
    agility: 0.03,
    attention: 0.4,
  },
  AVERAGE: {
    reaction: 11,
    aggression: 0.08,
    impatience: 0.028,
    agility: 0.05,
    attention: 0.65,
  },
  STRONG: {
    reaction: 8,
    aggression: 0.13,
    impatience: 0.02,
    agility: 0.09,
    attention: 0.9,
  },
};

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.75;
/** Close enough to get hit soon. */
const dangerRange = 2.6;
/** About as far, somebody slides after a shove. */
const slideLength = 2.1;
/** Whoever has just shoved keeps this distance until the next one. */
const safeDistance = 2.6;
/** It stays so far away from what is about to break. */
const respect = 0.4;
/** Nobody has the same idea for long. */
const shortestMood = 0.4 * stepsPerSecond;
const longestMood = 1.2 * stepsPerSecond;
const tolerance = 0.15;
/** So long, it waits once a round begins. */
const shortestLook = 0.4 * stepsPerSecond;
const longestLook = 1.4 * stepsPerSecond;

interface Place {
  readonly x: number;
  readonly z: number;
}

/** Plays Palettensumo with nothing but the keys a player has. */
export function createPalletSumoBot(
  pallet: Pallet,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  const memory: (readonly Pawn[])[] = [];
  /** From which side it wants to come, so that not everything is a head-on. */
  let detour = 0;
  let isAttentive = true;
  let moodEndsAt = -Infinity;
  /** When it begins to fight in this round. */
  let startsAt: number | undefined;

  function changeMood(step: number): void {
    detour = 2.4 * random() - 1.2;
    isAttentive = random() < weakness.attention;
    const range = longestMood - shortestMood;
    moodEndsAt = step + shortestMood + random() * range;
  }

  /** Where it wants to go while it does not shove. */
  function chooseGoal(me: Pawn, rival: Pawn, ground: Arena): Place {
    const center = ground.center ?? { x: 0, z: 0 };
    const distance = Math.max(0.01, distanceOf(me, rival));
    const away = {
      x: (me.x - rival.x) / distance,
      z: (me.z - rival.z) / distance,
    };
    const isCornered =
      distance < dangerRange && findRunway(me, away, ground) < slideLength;
    if (isCornered && isAttentive) {
      // Around the other one and back to the middle.
      const aside = { x: -away.z, z: away.x };
      const inward = (center.x - me.x) * aside.x + (center.z - me.z) * aside.z;
      const side = Math.sign(inward + detour) || 1;
      return {
        x: me.x + aside.x * side * 1.5 + (center.x - me.x) * 0.4,
        z: me.z + aside.z * side * 1.5 + (center.z - me.z) * 0.4,
      };
    }
    if (me.shoveCoolDownSteps > 0) {
      return {
        x: rival.x + away.x * safeDistance,
        z: rival.z + away.z * safeDistance + detour,
      };
    }
    // Whoever is closer to the middle shoves towards the edge, and not the other
    // way around. So it tries to get in between.
    const inward = {
      x: center.x - rival.x,
      z: center.z - rival.z,
    };
    const length = Math.max(0.01, Math.hypot(inward.x, inward.z));
    return {
      x: rival.x + (inward.x / length) * 0.8,
      z: rival.z + (inward.z / length) * 0.8 + detour,
    };
  }

  function wantsToShove(me: Pawn, rival: Pawn, ground: Arena): boolean {
    const distance = distanceOf(me, rival);
    const isAble = me.shoveCoolDownSteps === 0 && me.staggerSteps === 0;
    // What a bot remembers of somebody may be where it stands itself.
    if (!isAble || distance === 0 || distance > shoveRange) return false;
    const direction = {
      x: (rival.x - me.x) / distance,
      z: (rival.z - me.z) / distance,
    };
    const isDecisive = findRunway(rival, direction, ground) < slideLength;
    return random() < (isDecisive ? weakness.aggression : weakness.impatience);
  }

  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > weakness.reaction + 1) memory.shift();
    const me = pawns[position];
    const rival = memory[0]?.[1 - position];
    if (!me || !rival || hasFallen(me)) return idle;
    // What happened in the last round says nothing about this one.
    if (pallet.findInterval(step)) {
      memory.length = 0;
      startsAt = undefined;
      return idle;
    }
    // At first, both look each other up and down.
    startsAt ??= step + drawInteger(random, shortestLook, longestLook);
    // Nobody goes on looking while the other one runs them over.
    if (distanceOf(me, rival) < dangerRange)
      startsAt = Math.min(startsAt, step);
    if (step < startsAt) return idle;
    if (step >= moodEndsAt) changeMood(step);
    // What will be left once everything has broken off that already shakes
    const ground = pallet.arenaAt(step + palletSumo.announcedSteps);
    if (hasFallen(rival)) return walkTo(ground.center, me);
    if (wantsToShove(me, rival, ground)) return shoveAt(me, rival);
    const goal = keepOn(ground, chooseGoal(me, rival, ground));
    const isInDanger =
      distanceOf(me, rival) < shoveRange && rival.shoveCoolDownSteps === 0;
    const jump = isInDanger && random() < weakness.agility;
    return { ...walkTo(goal, me), jump };
  };
}

function walkTo(goal: Place, me: Pawn): Input {
  const directionTo = (missing: number) =>
    Math.abs(missing) < tolerance ? 0 : Math.sign(missing);
  return {
    ...idle,
    x: directionTo(goal.x - me.x),
    z: directionTo(goal.z - me.z),
  };
}

function shoveAt(me: Pawn, rival: Pawn): Input {
  const distance = distanceOf(me, rival);
  return {
    x: Math.round((rival.x - me.x) / distance),
    z: Math.round((rival.z - me.z) / distance),
    jump: false,
    shove: true,
  };
}

/** How far somebody can slide in a direction before the ground ends. */
function findRunway(
  from: Place,
  direction: Place,
  { center = { x: 0, z: 0 }, halfWidth, halfDepth }: Arena,
): number {
  const until = (value: number, pace: number, middle: number, reach: number) =>
    pace === 0 ? Infinity : (middle + Math.sign(pace) * reach - value) / pace;
  return Math.min(
    until(from.x, direction.x, center.x, halfWidth),
    until(from.z, direction.z, center.z, halfDepth),
  );
}

/** The closest place that is not too close to an edge. */
function keepOn(
  { center = { x: 0, z: 0 }, halfWidth, halfDepth }: Arena,
  goal: Place,
): Place {
  const limit = (value: number, middle: number, reach: number) => {
    const room = Math.max(0, reach - respect);
    return Math.min(middle + room, Math.max(middle - room, value));
  };
  return {
    x: limit(goal.x, center.x, halfWidth),
    z: limit(goal.z, center.z, halfDepth),
  };
}

function distanceOf(one: Place, other: Place): number {
  return Math.hypot(one.x - other.x, one.z - other.z);
}
