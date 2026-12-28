import { findDistance } from "../../shared/minigames/circle.ts";
import {
  findRidden,
  isLying,
  type Jar,
  pickleJar,
  type Slice,
} from "../../shared/minigames/pickle-jar.ts";
import {
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
  walkSpeed,
} from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import { findShoveAtNearest } from "./bot-shove.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** So many steps pass until it looks around again. */
  readonly attention: number;
  /** By so many seconds, it is wrong about how long a slice will last. */
  readonly misjudgment: number;
  /** How likely it uses a chance to shove, in every step. */
  readonly aggression: number;
  /** How likely it dares to jump in every step in which that would work. */
  readonly courage: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { attention: 26, misjudgment: 2.4, aggression: 0.03, courage: 0.16 },
  AVERAGE: { attention: 18, misjudgment: 1.5, aggression: 0.06, courage: 0.3 },
  STRONG: { attention: 10, misjudgment: 0.7, aggression: 0.12, courage: 0.6 },
};

/** Nobody thinks further ahead than this, in seconds. */
const horizon = 3.5;
/** So much longer another slice has to last to be worth the way. */
const laziness = 0.7;
/** From this far away of its edge, somebody gets out of the vinegar. */
const climbingReach = 0.85;
const tolerance = 0.2;

interface Place {
  readonly x: number;
  readonly z: number;
}

/** Hops through the jar with nothing but the keys a player has. */
export function createPickleJarBot(
  jar: Jar,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  let goal: number | undefined;
  let looksAt = -Infinity;

  /** How many seconds on a slice are worth the way there. */
  function rate(
    slice: Slice,
    me: Pawn,
    ridden: readonly (Slice | undefined)[],
    step: number,
  ): number {
    const isMine = ridden[position]?.index === slice.index;
    const others = ridden.filter(
      (one, index) => index !== position && one?.index === slice.index,
    ).length;
    const carrySteps = jar.findCarrySteps(slice.index, step);
    const soaking = ((1 - slice.soak) * carrySteps) / (others + 1);
    // Everybody can see that a slice is soft, but not when it will be.
    const falling = slice.softness > 0 ? 1 - slice.softness : Infinity;
    const lastingSteps = Math.min(soaking, falling * pickleJar.softSteps);
    const lasting = Math.min(horizon, lastingSteps / stepsPerSecond);
    const pace = walkSpeed * (isLying(me) ? pickleJar.paddling : 1);
    const way = Math.max(0, findDistance(slice, me) - slice.radius) / pace;
    const mistake = (random() - 0.5) * weakness.misjudgment;
    return lasting - 1.2 * way + mistake + (isMine ? laziness : 0);
  }

  function lookAround(
    me: Pawn,
    slices: readonly Slice[],
    ridden: readonly (Slice | undefined)[],
    step: number,
  ): void {
    looksAt = step + weakness.attention * (0.6 + 0.8 * random());
    let best = -Infinity;
    goal = undefined;
    for (const slice of slices) {
      if (slice.isUnder) continue;
      const rating = rate(slice, me, ridden, step);
      if (rating <= best) continue;
      best = rating;
      goal = slice.index;
    }
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me || jar.details.end) return idle;
    const slices = jar.slicesAt(step);
    const ridden = pawns.map((pawn) => findRidden(pawn, slices));
    const mine = ridden[position];
    const isLost = goal === undefined || slices[goal]?.isUnder;
    if (step >= looksAt || isLost) lookAround(me, slices, ridden, step);
    const target = goal === undefined ? undefined : slices[goal];
    // Nothing to stand on, so at least it does not get stuck at the glass.
    if (!target) return walkTo({ x: 0, z: 0 }, me);
    const push = findShoveAtNearest(position, pawns);
    if (push && random() < weakness.aggression) return push;
    const walk = walkTo(target, me);
    if (mine?.index === target.index) return walk;
    const distance = findDistance(target, me) - target.radius;
    const isReady = mine
      ? isAtEdge(mine, me, target) || distance < 0.6
      : isLying(me) && distance < climbingReach;
    return { ...walk, jump: isReady && random() < weakness.courage };
  };
}

/** Whether the next steps towards a place would lead into the vinegar. */
function isAtEdge(slice: Slice, me: Pawn, to: Place): boolean {
  const distance = Math.max(0.01, findDistance(me, to));
  const ahead = {
    x: me.x + (0.5 * (to.x - me.x)) / distance,
    z: me.z + (0.5 * (to.z - me.z)) / distance,
  };
  return findDistance(slice, ahead) > slice.radius;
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
