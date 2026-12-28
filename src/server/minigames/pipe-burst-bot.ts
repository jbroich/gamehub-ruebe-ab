import {
  directionOf,
  dockOf,
  findSpout,
  joints,
  pipeBurst,
  type PipeBurstDetails,
  readNetwork,
} from "../../shared/minigames/pipe-burst.ts";
import { idle, type Input, type Pawn } from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import { findShoveAtNearest } from "./bot-shove.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** So many steps it keeps doing what it does, before it looks again. */
  stubbornness: number;
  /** How likely it runs to the wrong pipe. */
  confusion: number;
  /** How likely it uses a chance to shove, in every step. */
  aggression: number;
  /** How far out it grabs a pipe, from 0 to 1. The far end is stronger. */
  lever: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { stubbornness: 36, confusion: 0.26, aggression: 0.012, lever: 0.66 },
  AVERAGE: { stubbornness: 28, confusion: 0.18, aggression: 0.02, lever: 0.72 },
  STRONG: { stubbornness: 21, confusion: 0.11, aggression: 0.028, lever: 0.79 },
};

/** Between the pipe and the body of whoever is about to push it. */
const readyDistance = 1;
/** Closer than this to its place, it begins to push. */
const tolerance = 0.45;
/** So far ahead, it sees that something is in the way. */
const sight = 1.25;

/** Runs from pipe to pipe and pushes them to its own side. */
export function createPipeBurstBot(
  rules: { readonly details: PipeBurstDetails },
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  let goal = 0;
  let decidesAt = 0;

  /** Where the water is, or where it will be soon, if a friend is there. */
  function choosePipe(pawns: readonly Pawn[], step: number, own: number) {
    const { pipe = 1, next = pipe } = findSpout(rules.details, step);
    if (random() < weakness.confusion) {
      return Math.floor(random() * joints.length);
    }
    const { swings } = readNetwork(pawns);
    const half = pawns.length / 2;
    const costOf = (candidate: number, delay: number) => {
      const helperCount = pawns.filter(
        (pawn, other) =>
          other !== position &&
          other < half === position < half &&
          distanceTo(candidate, pawn) < distanceTo(candidate, pawns[position]),
      ).length;
      const isOwn = dockOf(swings[candidate] ?? 0) === own;
      return (
        distanceTo(candidate, pawns[position]) +
        delay +
        (isOwn ? 1.5 : 0) +
        3 * helperCount
      );
    };
    return costOf(pipe, 0) <= costOf(next, 3) ? pipe : next;
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me) return idle;
    const own = position < pawns.length / 2 ? -1 : 1;
    if (step >= decidesAt) {
      goal = choosePipe(pawns, step, own);
      decidesAt = step + weakness.stubbornness * (0.6 + 0.8 * random());
    }
    const push = findShoveAtNearest(position, pawns);
    if (push && random() < weakness.aggression) return push;
    const { swings } = readNetwork(pawns);
    const joint = joints[goal];
    if (!joint) return idle;
    const direction = directionOf(swings[goal] ?? 0);
    // To push something to the left, one has to stand on its right.
    const away = { x: -own * direction.z, z: own * direction.x };
    const reach = weakness.lever * pipeBurst.pipeLength;
    const place = {
      x: joint.x + reach * direction.x + readyDistance * away.x,
      z: joint.z + reach * direction.z + readyDistance * away.z,
    };
    const missing = { x: place.x - me.x, z: place.z - me.z };
    const along = missing.x * direction.x + missing.z * direction.z;
    const across = missing.x * away.x + missing.z * away.z;
    if (Math.abs(along) < tolerance && across < tolerance && across > -1) {
      return head(-away.x, -away.z);
    }
    const input = head(missing.x, missing.z);
    return { ...input, jump: isBlocked(me, input, swings) };
  };
}

/** Rounds a direction to what the keys can do. */
function head(x: number, z: number): Input {
  const length = Math.hypot(x, z) || 1;
  return { ...idle, x: Math.round(x / length), z: Math.round(z / length) };
}

function distanceTo(pipe: number, pawn: Pawn | undefined): number {
  const joint = joints[pipe];
  if (!joint || !pawn) return Infinity;
  return Math.hypot(joint.x - pawn.x, joint.z + 1.6 - pawn.z);
}

/** Whether a pipe lies between somebody and where they are going. */
function isBlocked(me: Pawn, { x, z }: Input, swings: readonly number[]) {
  const length = Math.hypot(x, z);
  if (length === 0) return false;
  const ahead = {
    x: me.x + (x / length) * sight,
    z: me.z + (z / length) * sight,
  };
  return joints.some((joint, pipe) => {
    const direction = directionOf(swings[pipe] ?? 0);
    const sideOf = (point: { x: number; z: number }) =>
      (point.x - joint.x) * direction.z - (point.z - joint.z) * direction.x;
    const alongOf = (point: { x: number; z: number }) =>
      (point.x - joint.x) * direction.x + (point.z - joint.z) * direction.z;
    const [from, to] = [sideOf(me), sideOf(ahead)];
    if (from * to >= 0) return false;
    const share = from / (from - to);
    const along = alongOf(me) + share * (alongOf(ahead) - alongOf(me));
    return along > -0.4 && along < pipeBurst.pipeLength + 0.4;
  });
}
