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
  /** How likely it shoves outwards just because it can. */
  impatience: number;
  /**
   * How likely it jumps in every step in which it is about to be hit. That rarely
   * helps, so the good ones hardly ever do it.
   */
  agility: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { reaction: 12, aggression: 0.055, impatience: 0.055, agility: 0.012 },
  AVERAGE: { reaction: 11, aggression: 0.07, impatience: 0.07, agility: 0.01 },
  STRONG: {
    reaction: 10,
    aggression: 0.085,
    impatience: 0.085,
    agility: 0.008,
  },
};

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.75;
/** So many steps before it can shove again, it already presses the key like people. */
const earliness = 4;
/** About as far, somebody slides after a shove. */
const slideLength = 1.7;
/** It stays so far away from what is about to break. */
const respect = 0.4;
/** Nobody has the same idea for long. */
const shortestMood = 0.4 * stepsPerSecond;
const longestMood = 1.2 * stepsPerSecond;
/** So far on the way from the other one to the middle, it tries to be. */
const inwardShare = 0.45;
const tolerance = 0.15;
/** So many steps late at most, it notices that a round begins. */
const longestLook = 5;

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
  let moodEndsAt = -Infinity;
  /** When it begins to fight in this round. */
  let startsAt: number | undefined;

  function changeMood(step: number): void {
    detour = 1.2 * random() - 0.6;
    const range = longestMood - shortestMood;
    moodEndsAt = step + shortestMood + random() * range;
  }

  /** Where it wants to go while it does not shove. */
  function chooseGoal(rival: Pawn, ground: Arena): Place {
    const center = ground.center ?? { x: 0, z: 0 };
    // Whoever is closer to the middle shoves towards the edge, and not the other
    // way around. So it tries to get in between.
    return {
      x: rival.x + (center.x - rival.x) * inwardShare,
      z: rival.z + (center.z - rival.z) * inwardShare + detour,
    };
  }

  function wantsToShove(me: Pawn, rival: Pawn, ground: Arena): boolean {
    const distance = distanceOf(me, rival);
    // A press that comes a bit too early still counts, and everybody uses that.
    const isAble =
      Math.max(me.shoveCoolDownSteps, me.staggerSteps) <= earliness;
    // What a bot remembers of somebody may be where it stands itself.
    if (!isAble || distance === 0 || distance > shoveRange) return false;
    const direction = {
      x: (rival.x - me.x) / distance,
      z: (rival.z - me.z) / distance,
    };
    const isDecisive = findRunway(rival, direction, ground) < slideLength;
    if (isDecisive) return random() < weakness.aggression;
    // Whoever shoves the other one to the middle has only wasted a shove, unless
    // it would be hit itself with its back to the water.
    const { x, z } = ground.center ?? { x: 0, z: 0 };
    const outward = (rival.x - x) * direction.x + (rival.z - z) * direction.z;
    const isCornered =
      findRunway(me, { x: -direction.x, z: -direction.z }, ground) <
      1.5 * slideLength;
    return (outward > 0 || isCornered) && random() < weakness.impatience;
  }

  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > weakness.reaction + 1) memory.shift();
    const me = pawns[position];
    const seen = memory[0]?.[1 - position];
    const rival = seen && thinkAhead(seen, memory.length - 1);
    if (!me || !rival || hasFallen(me)) return idle;
    // What happened in the last round says nothing about this one.
    if (pallet.findInterval(step)) {
      memory.length = 0;
      startsAt = undefined;
      return idle;
    }
    startsAt ??= step + drawInteger(random, 0, longestLook);
    if (step < startsAt) return idle;
    if (step >= moodEndsAt) changeMood(step);
    // What will be left once everything has broken off that already shakes
    const ground = pallet.arenaAt(step + palletSumo.announcedSteps);
    if (hasFallen(rival)) return walkTo(ground.center, me);
    if (wantsToShove(me, rival, ground)) return shoveAt(me, rival);
    const goal = keepOn(ground, chooseGoal(rival, ground));
    const isInDanger =
      distanceOf(me, rival) < shoveRange && rival.shoveCoolDownSteps === 0;
    const jump = isInDanger && random() < weakness.agility;
    return { ...walkTo(goal, me), jump };
  };
}

/**
 * Where somebody is by now if they went on like that. Without it, whoever runs
 * straight at a bot always seems to be too far away for a shove.
 */
function thinkAhead(seen: Pawn, steps: number): Pawn {
  if (hasFallen(seen) || seen.staggerSteps > 0) return seen;
  const seconds = steps / stepsPerSecond;
  return {
    ...seen,
    x: seen.x + seen.velocityX * seconds,
    z: seen.z + seen.velocityZ * seconds,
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
