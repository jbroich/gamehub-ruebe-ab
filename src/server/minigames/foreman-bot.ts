import {
  findLane,
  findLaneZ,
  foreman,
  frontX,
  type BeltThing,
  type Shift,
} from "../../shared/minigames/foreman.ts";
import {
  bodyRadius,
  hasFallen,
  idle,
  stepsPerSecond,
  type Pawn,
} from "../../shared/movement.ts";
import { drawInteger, type Random } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** Plays Schichtleiter with nothing but the keys a player has. */
export function createForemanBot(shift: Shift, options: BotOptions): Autopilot {
  return options.position < shift.leaderCount
    ? createLeaderBot(shift, options)
    : createCrewBot(shift, options);
}

/** What makes a leader human. Times are in steps. */
interface LeaderWeaknesses {
  /** So long, it thinks before it moves on to the next lane. */
  shortestThought: number;
  longestThought: number;
  /** How often it aims at somebody, and not just anywhere. */
  aim: number;
  /** How often it saves up for something heavy. */
  heavyShare: number;
}

const leaderWeaknesses: Record<BotStrength, LeaderWeaknesses> = {
  WEAK: { shortestThought: 9, longestThought: 28, aim: 0.4, heavyShare: 0.15 },
  AVERAGE: {
    shortestThought: 3,
    longestThought: 13,
    aim: 0.7,
    heavyShare: 0.3,
  },
  STRONG: {
    shortestThought: 1,
    longestThought: 6,
    aim: 0.95,
    heavyShare: 0.35,
  },
};

/** Close enough to the middle of the lane. */
const laneTolerance = 0.25;
/** If something still does not work by then, another lane is a better idea. */
const longestWait = 1.2 * stepsPerSecond;

function createLeaderBot(
  shift: Shift,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { shortestThought, longestThought, aim, heavyShare } =
    leaderWeaknesses[strength];
  let plan: { lane: number; isHeavy: boolean; until: number } | undefined;
  let thinksUntil = 0;

  function think(step: number): void {
    plan = undefined;
    thinksUntil = step + drawInteger(random, shortestThought, longestThought);
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me || step < thinksUntil) return idle;
    if (!plan) {
      const crew = pawns.slice(shift.leaderCount).filter((p) => !hasFallen(p));
      const isHeavy = random() < heavyShare;
      // Something heavy is worth waiting for.
      const patience = isHeavy ? 2 * longestWait : longestWait;
      const lane = pickLane(crew, aim, random);
      plan = { lane, isHeavy, until: step + patience };
    }
    const { lane, isHeavy, until } = plan;
    const missing = findLaneZ(lane) - me.z;
    const z = Math.abs(missing) < laneTolerance ? 0 : Math.sign(missing);
    const isThere = findLane(me) === lane && z === 0;
    if (isThere && shift.canDrop(position, lane, isHeavy, step)) {
      think(step);
      return { ...idle, jump: !isHeavy, shove: isHeavy };
    }
    if (step > until) think(step);
    return { ...idle, z };
  };
}

/** Whoever is closest to the end of the belt is worth the most. */
function pickLane(crew: readonly Pawn[], aim: number, random: Random): number {
  const targets = crew.toSorted((one, other) => one.x - other.x).map(findLane);
  const target = random() < 0.35 ? (targets[1] ?? targets[0]) : targets[0];
  return target !== undefined && random() < aim
    ? target
    : drawInteger(random, 0, foreman.laneCount - 1);
}

/** What makes somebody of the crew human. Times are in steps. */
interface CrewWeaknesses {
  /** So late, it notices that it is stuck. */
  reaction: number;
  /** A jump comes up to this much too early or too late. */
  jumpError: number;
  /** The share of things that it only notices when it is stuck. */
  overlooked: number;
}

const crewWeaknesses: Record<BotStrength, CrewWeaknesses> = {
  WEAK: { reaction: 13, jumpError: 11, overlooked: 0.24 },
  AVERAGE: { reaction: 10, jumpError: 8, overlooked: 0.14 },
  STRONG: { reaction: 7, jumpError: 6, overlooked: 0.07 },
};

/** So long before the impact, a jump is right in the middle of its height. */
const bestJump = 8;
/** How often it prefers to go around something it could jump over. */
const evadeShare = 0.4;
/** Nobody runs along a straight line forever, but every step aside costs. */
const shortestMood = 2 * stepsPerSecond;
const longestMood = 6 * stepsPerSecond;
const longestStroll = 2.5;
const tolerance = 0.2;
const touching = 0.1;

function createCrewBot(
  shift: Shift,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = crewWeaknesses[strength];
  const widestZ = (foreman.laneCount * foreman.laneWidth) / 2 - bodyRadius;
  /** When to jump over which thing, before the impact. */
  const plans = new Map<number, number>();
  let goalZ: number | undefined;
  let moodEndsAt = 0;
  let stuckSteps = 0;

  function changeMood(me: Pawn, step: number): void {
    moodEndsAt = step + drawInteger(random, shortestMood, longestMood);
    const stroll = me.z + longestStroll * (2 * random() - 1);
    goalZ = Math.min(widestZ, Math.max(-widestZ, stroll));
  }

  /** Makes up its mind once, as soon as something is in the way. */
  function planJump(
    thing: BeltThing,
    things: readonly BeltThing[],
    me: Pawn,
  ): number {
    // The sum of two numbers is rarely close to the largest mistake.
    const mistake = weakness.jumpError * (random() + random() - 1);
    if (random() < weakness.overlooked) return -Infinity;
    const isTooHigh = thing.kind === "FRIDGE";
    if (isTooHigh || random() < evadeShare) {
      goalZ = findWayAround(thing, things, me, widestZ);
    }
    return isTooHigh ? -Infinity : bestJump + mistake;
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me || hasFallen(me)) return idle;
    const things = shift.thingsAt(step).filter(({ y }) => y === 0);
    const [next] = things
      .filter(
        ({ x, z, halfWidth, halfDepth }) =>
          x - halfWidth > me.x && Math.abs(z - me.z) < halfDepth + bodyRadius,
      )
      .toSorted((one, other) => one.x - other.x);
    // Every step aside costs ground, so nobody does that without need until
    // they are at the front. And if somebody else is in the way, they give up.
    if (!next && me.x < frontX - 1) goalZ = undefined;
    const hasTime = !next && me.x > frontX - 0.5;
    if (step >= moodEndsAt && hasTime) changeMood(me, step);

    let jump = false;
    const gap = next ? next.x - next.halfWidth - me.x - bodyRadius : Infinity;
    const isStuck = next !== undefined && gap < touching && me.y < next.height;
    stuckSteps = isStuck ? stuckSteps + 1 : 0;
    if (next) {
      const plan = plans.get(next.id) ?? planJump(next, things, me);
      plans.set(next.id, plan);
      const rolling = next.kind === "BARREL" ? foreman.barrelSpeed - 1 : 0;
      const approach = me.velocityX + rolling * shift.speedAt(step);
      jump = approach > 0 && (gap / approach) * stepsPerSecond <= plan;
      if (stuckSteps > weakness.reaction) {
        stuckSteps = 0;
        if (next.kind === "FRIDGE") {
          goalZ = findWayAround(next, things, me, widestZ);
        } else jump = true;
      }
    }
    const missing = (goalZ ?? me.z) - me.z;
    const z = Math.abs(missing) < tolerance ? 0 : Math.sign(missing);
    return { ...idle, x: 1, z, jump };
  };
}

/** The closest place next to everything that lies side by side with a thing. */
function findWayAround(
  thing: BeltThing,
  things: readonly BeltThing[],
  me: Pawn,
  widestZ: number,
): number {
  const row = things.filter(({ x }) => Math.abs(x - thing.x) < 1.3);
  const margin = bodyRadius + tolerance;
  const isFree = (z: number) =>
    row.every((other) => Math.abs(other.z - z) >= other.halfDepth + margin);
  const besides = row.flatMap(({ z, halfDepth }) =>
    // A bit more than needed, so that rounding does not decide.
    [-1, 1].map((side) => z + side * (halfDepth + margin + 0.01)),
  );
  const [closest] = besides
    .filter((z) => Math.abs(z) <= widestZ && isFree(z))
    .toSorted((one, other) => Math.abs(one - me.z) - Math.abs(other - me.z));
  return closest ?? me.z;
}
