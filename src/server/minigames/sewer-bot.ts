import {
  sewer,
  type Canal,
  type SewerObstacle,
} from "../../shared/minigames/sewer.ts";
import {
  bodyRadius,
  hasFallen,
  idle,
  stepsPerSecond,
  type Pawn,
} from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** So long, it needs to turn from one obstacle to the next one. */
  reaction: number;
  /** It jumps and ducks up to this much too early or too late. */
  timingError: number;
  /** How often it takes a pipe for a beam, or notices nothing at all. */
  confusion: number;
  /** How likely it uses a chance to shove, in every step. */
  aggression: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { reaction: 11, timingError: 8, confusion: 0.13, aggression: 0.01 },
  AVERAGE: {
    reaction: 8,
    timingError: 6.5,
    confusion: 0.08,
    aggression: 0.015,
  },
  STRONG: { reaction: 5, timingError: 5, confusion: 0.04, aggression: 0.02 },
};

/** So long before the impact, a jump is right in the middle of its height. */
const bestJump = 8;
const bestDuck = 6;
/** How often it rather jumps over the rats than going around them. */
const jumpShare = 0.55;
/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.7;
/** Close enough to where it wants to be. */
const tolerance = 0.12;
const shortestMood = 1.5 * stepsPerSecond;
const longestMood = 4 * stepsPerSecond;
const longestStroll = 2;

/** What a bot has made up its mind about. */
interface Plan {
  /** The number of the obstacle. */
  readonly id: number;
  readonly answer: "JUMP" | "DUCK" | "EVADE" | "NOTHING";
  /** So many steps before the impact, it does that. */
  readonly lead: number;
}

/** Plays Kanalratte with nothing but the keys a player has. */
export function createSewerBot(
  canal: Canal,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  const widestX = canal.halfWidth - bodyRadius;
  /** What it looks at. Nobody can think about two obstacles at once. */
  let plan: Plan | undefined;
  let attentiveFrom = 0;
  let goalX = 0;
  let moodEndsAt = -Infinity;

  function changeMood(me: Pawn, step: number): void {
    moodEndsAt = step + drawInteger(random, shortestMood, longestMood);
    const stroll = me.x + longestStroll * (2 * random() - 1);
    goalX = Math.min(widestX, Math.max(-widestX, stroll));
  }

  function makePlan(
    obstacle: SewerObstacle,
    all: readonly SewerObstacle[],
    me: Pawn,
  ): Plan {
    const { id, kind } = obstacle;
    // The sum of two numbers is rarely close to the largest mistake.
    const mistake = weakness.timingError * (random() + random() - 1);
    const answers = {
      PIPE: "DUCK",
      BEAM: "JUMP",
      FATBERG: "EVADE",
      RATS: random() < jumpShare ? "JUMP" : "EVADE",
    } as const;
    const answer = answers[kind];
    if (random() < weakness.confusion) {
      const wrong = { JUMP: "DUCK", DUCK: "JUMP", EVADE: "NOTHING" } as const;
      return { id, answer: wrong[answer], lead: bestJump + mistake };
    }
    if (answer === "EVADE") goalX = findWayAround(obstacle, all, me, widestX);
    const best = answer === "DUCK" ? bestDuck : bestJump;
    return { id, answer, lead: best + mistake };
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me || hasFallen(me)) return idle;
    const obstacles = canal.obstaclesAt(step);
    const ahead = obstacles.filter(
      ({ z, halfDepth }) => z - halfDepth - sewer.reach < me.z,
    );
    if (plan && !ahead.some(({ id }) => id === plan?.id)) {
      plan = undefined;
      attentiveFrom = step + weakness.reaction;
    }
    const [next] = ahead.toSorted((one, other) => other.z - one.z);
    if (!plan && next && step >= attentiveFrom) {
      plan = makePlan(next, obstacles, me);
    }
    if (step >= moodEndsAt && plan?.answer !== "EVADE") changeMood(me, step);
    const missing = goalX - me.x;
    const x = Math.abs(missing) < tolerance ? 0 : Math.sign(missing);

    const seen = ahead.find(({ id }) => id === plan?.id);
    if (plan && seen) {
      const gap = me.z - seen.z - seen.halfDepth - sewer.reach;
      const stepsLeft = (gap / canal.speedAt(step)) * stepsPerSecond;
      const isDue = stepsLeft <= plan.lead;
      if (isDue && plan.answer === "DUCK") return { ...idle, x, z: 1 };
      // Rats that swim past are no reason to jump.
      const isInTheWay =
        Math.abs(seen.x - me.x) < seen.halfWidth + bodyRadius + tolerance;
      if (isDue && isInTheWay && plan.answer === "JUMP") {
        return { ...idle, x, jump: true };
      }
    }
    const side = findShove(me, pawns, position);
    if (side !== undefined && random() < weakness.aggression) {
      return { ...idle, x: side, shove: true };
    }
    return { ...idle, x };
  };
}

/** The closest place next to everything that comes together with an obstacle. */
function findWayAround(
  obstacle: SewerObstacle,
  all: readonly SewerObstacle[],
  me: Pawn,
  widestX: number,
): number {
  const row = all.filter(({ z }) => Math.abs(z - obstacle.z) < 1);
  const margin = sewer.reach + 2 * tolerance;
  const isFree = (x: number) =>
    row.every((other) => Math.abs(other.x - x) >= other.halfWidth + margin);
  const besides = row.flatMap(({ x, halfWidth }) =>
    // A bit more than needed, so that rounding does not decide.
    [-1, 1].map((side) => x + side * (halfWidth + margin + 0.01)),
  );
  const [closest] = [me.x, ...besides]
    .filter((x) => Math.abs(x) <= widestX && isFree(x))
    .toSorted((one, other) => Math.abs(one - me.x) - Math.abs(other - me.x));
  return closest ?? me.x;
}

/** On which side somebody stands in reach, from -1 to 1. */
function findShove(
  me: Pawn,
  pawns: readonly Pawn[],
  position: number,
): number | undefined {
  if (me.shoveCoolDownSteps > 0 || me.staggerSteps > 0) return undefined;
  const target = pawns.find(
    (other, index) =>
      index !== position &&
      !hasFallen(other) &&
      Math.abs(other.z - me.z) < bodyRadius &&
      Math.abs(other.x - me.x) < shoveRange,
  );
  return target && (target.x < me.x ? -1 : 1);
}
