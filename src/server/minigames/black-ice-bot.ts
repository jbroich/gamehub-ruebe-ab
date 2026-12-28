import {
  blackIce,
  findAimKeys,
  findBestDistance,
  findLeader,
  findPoints,
  findReach,
  type IceRink,
  type Push,
} from "../../shared/minigames/black-ice.ts";
import { findSlideSpeed } from "../../shared/minigames/loose-things.ts";
import {
  idle,
  round,
  stepsPerSecond,
  type Pawn,
} from "../../shared/movement.ts";
import { drawInteger, type Random } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** So long, it looks at the plate before it does anything. */
  thinking: { least: number; most: number };
  /** How many pushes it thinks through before it picks one. */
  ideas: number;
  /** It aims up to this much next to where it wants to, in radians, */
  aimError: number;
  /** and lets go up to this much too early or too late. */
  releaseError: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    thinking: { least: 24, most: 70 },
    ideas: 1,
    aimError: 0.13,
    releaseError: 5,
  },
  AVERAGE: {
    thinking: { least: 18, most: 60 },
    ideas: 4,
    aimError: 0.1,
    releaseError: 3.8,
  },
  STRONG: {
    thinking: { least: 14, most: 50 },
    ideas: 8,
    aimError: 0.055,
    releaseError: 2,
  },
};

/** Long enough for almost every block to come to rest. */
const foresight = 2.5 * stepsPerSecond;
/** With nothing on the plate, somebody is as bad as from this far away. */
const nothing = 5;
/** Closer than half a turn, it cannot aim any better with the keys. */
const tolerance = blackIce.turn * 0.6;

/** Where to aim, and for how long to gather strength. */
interface Plan {
  readonly turn: number;
  readonly beginsAt: number;
  readonly facingX: number;
  readonly facingZ: number;
  readonly windUpSteps: number;
}

/** Plays Glatteis with nothing but the keys a player has. */
export function createBlackIceBot(
  rink: IceRink,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  let plan: Plan | undefined;
  let wakesUpAt = { turn: -1, step: 0 };
  const home = rink.createPawns()[position];
  if (!home) throw new Error(`Nobody stands at ${position}`);

  return (pawns, step) => {
    const me = pawns[position];
    const current = rink.findTurn(step);
    if (!me || !rink.hasBlock(position, step)) return idle;
    if (wakesUpAt.turn !== current) {
      const { least, most } = weakness.thinking;
      // With the last block of a game, everybody waits for the others.
      const isLast = current % blackIce.turnsPerGame > 0;
      const delay = drawInteger(random, least, isLast ? most * 1.3 : most);
      wakesUpAt = { turn: current, step: step + delay };
    }
    if (step < wakesUpAt.step) return idle;
    if (plan?.turn !== current) {
      plan = makePlan(rink, me, position, step, weakness, random);
    }
    // Which way the face still has to turn, as the sine of the angle.
    const missing = me.facingZ * plan.facingX - me.facingX * plan.facingZ;
    const isAiming = Math.abs(missing) > tolerance;
    const keys = isAiming ? findAimKeys(home, Math.sign(missing)) : idle;
    const isPulling =
      !isAiming || (me.windUpSteps !== undefined && me.windUpSteps > 0);
    const isDone = (me.windUpSteps ?? 0) >= plan.windUpSteps;
    return { ...keys, jump: isPulling && !isDone };
  };
}

/** Thinks some pushes through and takes the best one, or what it takes for it. */
function makePlan(
  rink: IceRink,
  me: Pawn,
  position: number,
  step: number,
  { ideas, aimError, releaseError }: Weaknesses,
  random: Random,
): Plan {
  const mistake = () => random() + random() - 1;
  const leader = findLeader(rink.blocksAt(step - 1));
  const isLeading = !leader || leader.owner === position;
  let best = { score: -Infinity, x: 0, z: 1, windUpSteps: 0 };
  for (let idea = 0; idea < ideas; idea++) {
    // The first idea is always the obvious one. After that, it thinks about
    // getting rid of whoever is better.
    const isHit = idea % 2 === 1 && !isLeading;
    const target = isHit ? leader : { x: 0, z: 0 };
    const [wayX, wayZ] = [target.x - me.x, target.z - me.z];
    const distance = Math.sqrt(wayX * wayX + wayZ * wayZ);
    const turn = idea < 2 ? 0 : 0.12 * mistake();
    const further = isHit ? 1.5 + 3 * random() : 0.4 * idea * random();
    const windUpSteps = findWindUp(distance - blackIce.blockDistance + further);
    const [x, z] = turnBy(wayX / distance, wayZ / distance, turn);
    const push = pushFrom(me, position, step, x, z, windUpSteps);
    const score = ideas === 1 ? 0 : judge(rink, push, position);
    if (score > best.score) best = { score, x, z, windUpSteps };
  }
  const [facingX, facingZ] = turnBy(best.x, best.z, aimError * mistake());
  return {
    turn: rink.findTurn(step),
    beginsAt: step,
    facingX,
    facingZ,
    windUpSteps: Math.max(2, best.windUpSteps + releaseError * mistake()),
  };
}

/** How good it would be for the bot, and how bad for everybody else. */
function judge(rink: IceRink, push: Push, position: number): number {
  const blocks = rink.predict(push, foresight);
  const points = findPoints(blocks, rink.figureCount);
  const best = Math.max(...points.filter((_, index) => index !== position));
  const distance = Math.min(nothing, findBestDistance(blocks, position));
  return (points[position] ?? 0) - best / 2 - distance / 4;
}

function pushFrom(
  me: Pawn,
  position: number,
  step: number,
  facingX: number,
  facingZ: number,
  windUpSteps: number,
): Push {
  const speed = findSlideSpeed(findReach(windUpSteps), blackIce.block);
  return {
    step,
    position,
    x: round(me.x + facingX * blackIce.blockDistance),
    z: round(me.z + facingZ * blackIce.blockDistance),
    velocityX: round(facingX * speed),
    velocityZ: round(facingZ * speed),
  };
}

function findWindUp(reach: number): number {
  const { shortestReach, longestReach, windUp } = blackIce;
  const share = (reach - shortestReach) / (longestReach - shortestReach);
  return Math.min(1, Math.max(0, share)) * windUp;
}

function turnBy(x: number, z: number, angle: number): [number, number] {
  const [sine, cosine] = [Math.sin(angle), Math.cos(angle)];
  return [x * cosine + z * sine, z * cosine - x * sine];
}
