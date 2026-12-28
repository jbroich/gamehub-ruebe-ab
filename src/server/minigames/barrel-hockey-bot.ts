import {
  axleOf,
  barrelHockey,
  type Barrel,
  findContact,
  readBarrels,
  type Rink,
} from "../../shared/minigames/barrel-hockey.ts";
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

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** So late, it sees what the barrel does. */
  reaction: number;
  /** How likely it shoves in every step in which that makes sense. */
  aggression: number;
  /** How far it aims beside the goal, in meters. */
  aimError: number;
  /** How often it cares about its own goal while somebody else attacks. */
  discipline: number;
  /** How likely it jumps out of the way of a fast barrel in every step. */
  agility: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 12,
    aggression: 0.08,
    aimError: 2.4,
    discipline: 0.4,
    agility: 0.03,
  },
  AVERAGE: {
    reaction: 11,
    aggression: 0.1,
    aimError: 2.1,
    discipline: 0.55,
    agility: 0.07,
  },
  STRONG: {
    reaction: 6,
    aggression: 0.3,
    aimError: 0.8,
    discipline: 0.92,
    agility: 0.14,
  },
};

interface Place {
  readonly x: number;
  readonly z: number;
}

const { barrel: kind, kickReach } = barrelHockey;
/** So far behind the barrel, it takes a run-up. */
const runUp = 1.25;
/** Around the barrel, there is this much room for a body. */
const detour = kind.halfLength + kind.radius + bodyRadius + 0.15;
const shortestMood = 0.7 * stepsPerSecond;
const longestMood = 1.8 * stepsPerSecond;
const tolerance = 0.15;

/** Plays Fasshockey with nothing but the keys a player has. */
export function createBarrelHockeyBot(
  rink: Rink,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  const team = rink.teamOf(position);
  /** To the goal of the others. */
  const ahead = team === 0 ? 1 : -1;
  const memory: (readonly Barrel[])[] = [];
  let aim = 0;
  let isDisciplined = true;
  let moodEndsAt = -Infinity;

  function changeMood(step: number): void {
    moodEndsAt = step + drawInteger(random, shortestMood, longestMood);
    aim = weakness.aimError * (random() + random() - 1);
    isDisciplined = random() < weakness.discipline;
  }

  /** Only one of a team goes for a barrel, and that is whoever is closest. */
  function isAttacking(pawns: readonly Pawn[], barrel: Barrel): boolean {
    if (barrel.restSteps > 0) return false;
    const wayOf = (pawn: Pawn) => {
      // Whoever is in front of it has to get around it first.
      const isInFront = (pawn.x - barrel.x) * ahead > 0;
      return distanceBetween(pawn, barrel) + (isInFront ? 1.5 : 0);
    };
    const own = wayOf(pawns[position] as Pawn);
    return pawns.every(
      (pawn, other) =>
        other === position ||
        rink.teamOf(other) !== team ||
        wayOf(pawn) >= own - 0.01 * Math.sign(other - position),
    );
  }

  /** Behind the barrel, and then through it. */
  function attack(me: Pawn, barrel: Barrel): Place {
    const goal = { x: ahead * (rink.halfWidth + 0.8), z: aim };
    const way = { x: goal.x - barrel.x, z: goal.z - barrel.z };
    const length = Math.max(0.1, Math.hypot(way.x, way.z));
    const [x, z] = [way.x / length, way.z / length];
    const mine = { x: barrel.x - me.x, z: barrel.z - me.z };
    const along = mine.x * x + mine.z * z;
    const beside = mine.x * z - mine.z * x;
    if (along > 0.3 && Math.abs(beside) < 0.75) return barrel;
    const start = { x: barrel.x - x * runUp, z: barrel.z - z * runUp };
    if (along > -0.2) return start;
    // It is on the wrong side, so it runs around it.
    const side = beside > 0 ? -1 : 1;
    return {
      x: barrel.x + side * z * detour,
      z: barrel.z - side * x * detour,
    };
  }

  /** Between the barrel and the own goal. */
  function defend(barrel: Barrel): Place {
    const goalX = -ahead * (rink.halfWidth - 0.9);
    const share = isDisciplined ? 0.3 : 0.65;
    return {
      x: goalX + (barrel.x - goalX) * share,
      z: barrel.z * (isDisciplined ? 0.55 : 0.9),
    };
  }

  function wantsToShove(me: Pawn, barrel: Barrel): boolean {
    if (me.shoveCoolDownSteps > 0 || barrel.y > 0.4) return false;
    const contact = findContact(barrel, me);
    const reach = bodyRadius + kind.radius + kickReach - 0.1;
    if (contact.distance > reach) return false;
    // Away from the own goal is always a good idea.
    const isUseful = contact.x * ahead > 0.35;
    return isUseful && random() < weakness.aggression;
  }

  return (pawns, step) => {
    memory.push(readBarrels(pawns));
    if (memory.length > weakness.reaction + 1) memory.shift();
    const me = pawns[position];
    const seen = memory[0];
    if (!me || !seen || me.staggerSteps > 0) return idle;
    if (step >= moodEndsAt) changeMood(step);
    // Everybody guesses where something is that moves evenly.
    const late = weakness.reaction / stepsPerSecond;
    const barrels = seen
      .map((one) => ({
        ...one,
        x: one.x + one.velocityX * late,
        z: one.z + one.velocityZ * late,
      }))
      .toSorted((a, b) => distanceBetween(me, a) - distanceBetween(me, b));
    const target = barrels.find((one) => isAttacking(pawns, one));
    // Whoever stays behind looks at the one that is closer to their goal.
    const [threat] = barrels
      .filter(({ restSteps }) => restSteps === 0)
      .toSorted((a, b) => (a.x - b.x) * ahead);
    const [closest] = barrels;
    const barrel = target ?? threat ?? closest;
    if (!barrel) return idle;
    if (wantsToShove(me, barrel)) {
      const contact = findContact(barrel, me);
      return {
        x: Math.round(contact.x),
        z: Math.round(contact.z),
        jump: false,
        shove: true,
      };
    }
    const goal = target ? attack(me, target) : defend(barrel);
    const jump = isInDanger(me, barrel) && random() < weakness.agility;
    return { ...walkTo(me, goal), jump };
  };
}

/** Whether a barrel rolls towards somebody that would flatten them. */
function isInDanger(me: Pawn, barrel: Barrel): boolean {
  const { x, z, distance } = findContact(barrel, me);
  const threat = -(barrel.velocityX * x + barrel.velocityZ * z);
  const axle = axleOf(barrel);
  const isRolling = Math.abs(axle.x * x + axle.z * z) < 0.8;
  return isRolling && threat > barrelHockey.flattenSpeed && distance < 2.6;
}

function walkTo(me: Pawn, goal: Place): Input {
  const x = goal.x - me.x;
  const z = goal.z - me.z;
  const length = Math.hypot(x, z);
  if (length < tolerance) return idle;
  return {
    ...idle,
    x: Math.round(x / length) + 0,
    z: Math.round(z / length) + 0,
  };
}

function distanceBetween(one: Place, other: Place): number {
  return Math.hypot(one.x - other.x, one.z - other.z);
}
