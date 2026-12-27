import type { Belt, BeltItem } from "../../shared/minigames/shredder.ts";
import { shredder } from "../../shared/minigames/shredder.ts";
import {
  bodyRadius,
  hasFallen,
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
  /** So late, it notices what the others do, and that it is stuck. */
  reaction: number;
  /** A jump comes up to this much too early or too late. */
  jumpError: number;
  /** The share of crates and barrels that it only notices when it is stuck. */
  overlooked: number;
  /** How likely it uses a chance to shove, in every step. */
  aggression: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { reaction: 12, jumpError: 10, overlooked: 0.18, aggression: 0.03 },
  AVERAGE: { reaction: 10, jumpError: 8, overlooked: 0.12, aggression: 0.05 },
  STRONG: { reaction: 8, jumpError: 6, overlooked: 0.07, aggression: 0.07 },
};

/** So long before the impact, a jump is right in the middle of its height. */
const bestJump = 8;
/** How often it prefers to go around something. */
const evadeShare = 0.4;
/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.7;
/** Shoving somebody away from the blades would only help them. */
const helpfulShove = 0.5;
/** Nobody runs along a straight line forever, but every step aside costs. */
const shortestMood = 2 * stepsPerSecond;
const longestMood = 6 * stepsPerSecond;
const longestStroll = 3;
const chaseShare = 0.35;
/** Close enough to where it wants to be. */
const tolerance = 0.2;
const touching = 0.1;

/** Plays Häcksler with nothing but the keys a player has. */
export function createShredderBot(
  belt: Belt,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  /** From here on, there is only the rail. */
  const widestX = belt.halfWidth - bodyRadius;
  const memory: (readonly Pawn[])[] = [];
  /** When to jump over which item, before the impact. */
  const plans = new Map<number, number>();
  /** Where it wants to run, until it is in the mood for something else. */
  let goalX = 0;
  let moodEndsAt = -Infinity;
  let stuckSteps = 0;

  function changeMood(me: Pawn, others: readonly Pawn[], step: number): void {
    moodEndsAt = step + drawInteger(random, shortestMood, longestMood);
    const rival = findNearest(me, others);
    const stroll = me.x + longestStroll * (2 * random() - 1);
    const goal = rival && random() < chaseShare ? rival.x : stroll;
    goalX = Math.min(widestX, Math.max(-widestX, goal));
  }

  /** Makes up its mind once, as soon as something is in the way. */
  function planJump(item: BeltItem, me: Pawn): number {
    // The sum of two numbers is rarely close to the largest mistake.
    const mistake = weakness.jumpError * (random() + random() - 1);
    const isOverlooked = random() < weakness.overlooked;
    if (!isOverlooked && random() < evadeShare) {
      goalX = findWayAround(item, me, widestX);
    }
    return isOverlooked ? -Infinity : bestJump + mistake;
  }

  function wantsToJump(me: Pawn, step: number): boolean {
    const item = findNextItem(belt.itemsAt(step), me);
    const gap = item
      ? item.z - item.halfDepth - me.z - bodyRadius
      : Number.POSITIVE_INFINITY;
    const isStuck = item && gap < touching && me.y < item.height;
    stuckSteps = isStuck ? stuckSteps + 1 : 0;
    if (!item) return false;
    if (stuckSteps > weakness.reaction) return true;
    const plan = plans.get(item.id) ?? planJump(item, me);
    plans.set(item.id, plan);
    const rolling = item.kind === "BARREL" ? shredder.barrelSpeed - 1 : 0;
    const approach = me.velocityZ + rolling * belt.speedAt(step);
    return approach > 0 && (gap / approach) * stepsPerSecond <= plan;
  }

  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > weakness.reaction + 1) memory.shift();
    const me = pawns[position];
    if (!me || hasFallen(me)) return idle;
    const others = (memory[0] ?? []).filter(
      (pawn, index) => index !== position && !hasFallen(pawn),
    );
    if (step >= moodEndsAt) changeMood(me, others, step);
    const shove = findShove(me, others);
    if (shove && random() < weakness.aggression) return shove;
    const jump = wantsToJump(me, step);
    const missing = goalX - me.x;
    return {
      x: Math.abs(missing) < tolerance ? 0 : Math.sign(missing),
      z: 1,
      jump,
      shove: false,
    };
  };
}

/** The closest item that comes towards the pawn. */
function findNextItem(
  items: readonly BeltItem[],
  me: Pawn,
): BeltItem | undefined {
  return items
    .filter(
      (item) =>
        item.z - item.halfDepth > me.z &&
        Math.abs(item.x - me.x) < item.halfWidth + bodyRadius,
    )
    .toSorted((one, other) => one.z - other.z)[0];
}

/** The closer side, unless there is no room between the item and the rail. */
function findWayAround(item: BeltItem, me: Pawn, widestX: number): number {
  const distance = item.halfWidth + bodyRadius + tolerance;
  const side = me.x < item.x ? -1 : 1;
  const closer = item.x + side * distance;
  const isPossible = Math.abs(closer) <= widestX;
  return isPossible ? closer : item.x - side * distance;
}

/** Turns towards somebody in reach and shoves, all with one press of the keys. */
function findShove(me: Pawn, others: readonly Pawn[]): Input | undefined {
  if (me.shoveCoolDownSteps > 0 || me.staggerSteps > 0) return undefined;
  const target = findNearest(me, others);
  if (!target) return undefined;
  const distance = distanceOf(me, target);
  const x = (target.x - me.x) / distance;
  const z = (target.z - me.z) / distance;
  // What a bot remembers of somebody may be where it stands itself.
  if (distance === 0 || distance > shoveRange) return undefined;
  if (z > helpfulShove) return undefined;
  return { x: Math.round(x), z: Math.round(z), jump: false, shove: true };
}

function findNearest(me: Pawn, others: readonly Pawn[]): Pawn | undefined {
  return others.toSorted(
    (one, other) => distanceOf(me, one) - distanceOf(me, other),
  )[0];
}

function distanceOf(one: Pawn, other: Pawn): number {
  return Math.hypot(one.x - other.x, one.z - other.z);
}
