import {
  type Board,
  cleaver,
  flagX,
  homeX,
  isSliced,
  readAnnouncement,
  readState,
} from "../../shared/minigames/cleaver.ts";
import {
  bodyRadius,
  idle,
  stepsPerSecond,
  type Pawn,
} from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** Plays Hackbeil with nothing but the keys a player has. */
export function createCleaverBot(board: Board, options: BotOptions): Autopilot {
  return board.isLeader(options.position)
    ? createLeaderBot(board, options)
    : createRunnerBot(board, options);
}

/** What makes a leader human. Times are in steps. */
interface LeaderWeaknesses {
  /** So late, it sees where everybody is. */
  reaction: number;
  /** How much of the way until the blow lands it thinks of. */
  foresight: number;
  /** How likely it strikes in every step in which somebody would be hit. */
  nerve: number;
  /** How often it looks for old notches first. */
  care: number;
  /** Between two directions while it rattles. */
  rattlePause: number;
}

const leaderWeaknesses: Record<BotStrength, LeaderWeaknesses> = {
  WEAK: {
    reaction: 12,
    foresight: 0.75,
    nerve: 0.15,
    care: 0.35,
    rattlePause: 11,
  },
  AVERAGE: {
    reaction: 7,
    foresight: 0.95,
    nerve: 0.42,
    care: 0.65,
    rattlePause: 7,
  },
  STRONG: {
    reaction: 5,
    foresight: 1,
    nerve: 0.55,
    care: 0.92,
    rattlePause: 5,
  },
};

/** From the key to the wood. */
const blowSteps = cleaver.announceSteps + cleaver.fallSteps;
const shortestMood = 0.6 * stepsPerSecond;
const longestMood = 1.6 * stepsPerSecond;

function createLeaderBot(
  board: Board,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = leaderWeaknesses[strength];
  const memory: (readonly Pawn[])[] = [];
  let prey: number | undefined;
  let isCareful = true;
  let moodEndsAt = -Infinity;

  /** Where somebody will be once the blade is there, as far as one can tell. */
  function foresee(pawn: Pawn): { x: number; z: number } {
    const steps = (blowSteps + weakness.reaction) * weakness.foresight;
    const seconds = steps / stepsPerSecond;
    return {
      x: pawn.x + pawn.velocityX * seconds,
      z: pawn.z + pawn.velocityZ * seconds,
    };
  }

  function choosePrey(me: Pawn, seen: readonly Pawn[]): number | undefined {
    const [best] = seen
      .map((pawn, index) => {
        const { x } = foresee(pawn);
        const isReachable = x > homeX && x < flagX;
        const isTarget = !board.isLeader(index) && !isSliced(pawn);
        const worth = (pawn.loot ? 2.4 : 0) - Math.abs(x - me.x) + 2 * random();
        return { index, worth: isTarget && isReachable ? worth : -Infinity };
      })
      .filter(({ worth }) => worth > -Infinity)
      .toSorted((one, other) => other.worth - one.worth);
    return best?.index;
  }

  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > weakness.reaction + 1) memory.shift();
    const me = pawns[position];
    const seen = memory[0];
    if (!me || !seen) return idle;
    if (readState(me) === "STUCK") {
      const isLeft = Math.floor(step / weakness.rattlePause) % 2 === 0;
      return { ...idle, x: isLeft ? -1 : 1 };
    }
    if (step >= moodEndsAt) {
      moodEndsAt = step + drawInteger(random, shortestMood, longestMood);
      isCareful = random() < weakness.care;
      prey = choosePrey(me, seen);
    }
    const target = prey === undefined ? undefined : seen[prey];
    if (!target || isSliced(target)) {
      prey = undefined;
      moodEndsAt = Math.min(moodEndsAt, step + 4);
      return idle;
    }
    const goal = foresee(target);
    const { blade } = cleaver;
    const isHit = seen.some((pawn, index) => {
      if (board.isLeader(index) || isSliced(pawn)) return false;
      const place = foresee(pawn);
      return (
        Math.abs(place.x - me.x) < blade.halfWidth + 0.35 &&
        Math.abs(place.z - me.z) < blade.halfDepth + 0.1
      );
    });
    const isNotched = isCareful && board.findNotch(me) !== undefined;
    if (isHit && !isNotched && random() < weakness.nerve) {
      return { ...idle, jump: true };
    }
    // Next to an old notch, there is always fresh wood.
    const x = isNotched ? me.x + (goal.x > me.x ? 1 : -1) : goal.x;
    return { ...idle, x: signOf(x - me.x), z: signOf(goal.z - me.z) };
  };
}

/** What makes a runner human. Times are in steps. */
interface RunnerWeaknesses {
  reaction: number;
  /** How often they notice that a cleaver is about to come down. */
  attention: number;
  /** How far from a cleaver they stop to wait for a better moment. */
  caution: number;
  /** How likely they jump over the tremor. */
  agility: number;
}

const runnerWeaknesses: Record<BotStrength, RunnerWeaknesses> = {
  WEAK: { reaction: 11, attention: 0.45, caution: 0.15, agility: 0.2 },
  AVERAGE: { reaction: 8, attention: 0.75, caution: 0.3, agility: 0.45 },
  STRONG: { reaction: 5, attention: 0.86, caution: 0.45, agility: 0.75 },
};

function createRunnerBot(
  board: Board,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = runnerWeaknesses[strength];
  const memory: (readonly Pawn[])[] = [];
  let laneZ = 0;
  let isAttentive = true;
  let isBold = false;
  let moodEndsAt = -Infinity;

  function changeMood(step: number): void {
    moodEndsAt = step + drawInteger(random, shortestMood, longestMood);
    laneZ = (cleaver.halfDepth - bodyRadius) * (2 * random() - 1);
    isAttentive = random() < weakness.attention;
    isBold = random() > weakness.caution;
  }

  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > weakness.reaction + 1) memory.shift();
    const me = pawns[position];
    const seen = memory[0];
    if (!me || !seen || isSliced(me)) return idle;
    if (step >= moodEndsAt) changeMood(step);
    const way = me.loot ? -1 : 1;
    const { blade } = cleaver;
    let x = way;
    let z = signOf(laneZ - me.z, 0.3);
    let jump = false;
    for (const leader of seen.slice(0, board.leaderCount)) {
      const state = readState(leader);
      const gap = (leader.x - me.x) * way;
      const beside = Math.abs(leader.z - me.z);
      const isBelow =
        Math.abs(gap) < blade.halfWidth + 0.6 && beside < blade.halfDepth + 0.6;
      if (state === "ANNOUNCED" || state === "FALLING") {
        if (!isAttentive) continue;
        const isAhead = gap > 0;
        // Out from below it, or not in there at all.
        if (isBelow) x = isAhead && gap > 0.35 ? -way : way;
        else if (isAhead && gap < 1.5 && beside < blade.halfDepth + 0.5) x = 0;
        const isLate = state === "FALLING" || readAnnouncement(leader) > 0.8;
        jump ||= isLate && random() < weakness.agility * 0.4;
      } else if (state === "HANGING" && !isBold) {
        // Around it, where the blade does not reach.
        const isClose = gap > 0 && gap < 2.6;
        if (isClose && beside < blade.halfDepth + 0.4) {
          const free = leader.z > 0 ? -1 : 1;
          z = free;
        }
      }
    }
    return { x, z, jump, shove: false };
  };
}

function signOf(missing: number, tolerance = 0.18): number {
  return Math.abs(missing) < tolerance ? 0 : Math.sign(missing);
}
