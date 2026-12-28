import type { Food, Rubbish } from "../../shared/minigames/backyard.ts";
import {
  ratBody,
  ratRace,
  readRat,
  type Yard,
} from "../../shared/minigames/rat-race.ts";
import { idle, type Pawn } from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** So many meters before a row, it begins to think about it. */
  readonly sight: number;
  /** So many steps pass until it does something about what it sees. */
  readonly reaction: number;
  /** The share of rubbish it does not notice in time. */
  readonly overlooked: number;
  /** It jumps up to this much too early or too late, in meters. */
  readonly jumpError: number;
  /** How likely it presses the wrong key first. */
  readonly clumsiness: number;
  /** How many lanes it would change for a piece of cheese. */
  readonly greed: number;
  /** How likely it uses a chance to bite, in every step. */
  readonly aggression: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    sight: 7.5,
    reaction: 13,
    overlooked: 0.17,
    jumpError: 1.8,
    clumsiness: 0.1,
    greed: 1,
    aggression: 0.008,
  },
  AVERAGE: {
    sight: 8.5,
    reaction: 11,
    overlooked: 0.1,
    jumpError: 1.5,
    clumsiness: 0.06,
    greed: 1.3,
    aggression: 0.012,
  },
  STRONG: {
    sight: 9.5,
    reaction: 9,
    overlooked: 0.06,
    jumpError: 1.3,
    clumsiness: 0.04,
    greed: 1.6,
    aggression: 0.018,
  },
};

/** From the chest to the thing, a jump is best there. */
const bestJump = 1.3;
/** What it costs to run into something, compared to changing the lane once. */
const costs = { BIN: 9, SACK: 0.9, FENCE: 0.9 } as const;
const wrongSteps = 7;

/** Rides a rat with nothing but the keys a player has. */
export function createRatRaceBot(
  yard: Yard,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  const lanes = Array.from({ length: yard.laneCount }, (_, lane) => lane);
  /** How badly it is going to jump, or undefined for whatever it overlooks. */
  const errors = new Map<number, number | undefined>();
  /** What it saw, because nobody reacts at once. */
  const memory: (readonly Pawn[])[] = [];
  /** What it thinks about right now, by the number of the closest thing. */
  let topic = -1;
  let actsAt = 0;
  let wrongUntil = 0;
  let goal = 0;

  /** Decides that only once. */
  function errorFor(id: number): number | undefined {
    if (!errors.has(id)) {
      const isOverlooked = random() < weakness.overlooked;
      const error = weakness.jumpError * (random() + random() - 1);
      errors.set(id, isOverlooked ? undefined : error);
    }
    return errors.get(id);
  }

  function chooseLane(
    own: number,
    ahead: readonly (Rubbish | Food)[],
    others: readonly number[],
  ): number {
    const [next, later] = splitRows(ahead);
    const rate = (lane: number, row: readonly (Rubbish | Food)[]) => {
      const thing = row.find((one) => one.lane === lane);
      if (!thing) return 0;
      if (!("kind" in thing)) return -weakness.greed;
      return errorFor(thing.id) === undefined ? 0 : costs[thing.kind];
    };
    const costOf = (lane: number) => {
      const afterwards = lanes.map(
        (other) => 0.6 * Math.abs(other - lane) + rate(other, later),
      );
      const crowd = others.filter((other) => other === lane).length;
      return (
        Math.abs(lane - own) +
        rate(lane, next) +
        Math.min(...afterwards) +
        0.4 * crowd
      );
    };
    return lanes.reduce((best, lane) =>
      costOf(lane) < costOf(best) ? lane : best,
    );
  }

  return (pawns, step) => {
    const me = pawns[position];
    memory.push(pawns);
    if (memory.length > weakness.reaction) memory.shift();
    const seen = memory[0] ?? pawns;
    if (!me) return idle;
    const rat = readRat(me);
    const { sight } = weakness;
    const isAhead = ({ x }: { readonly x: number }) =>
      x > me.x + 0.5 && x < me.x + 2 * sight;
    const rubbish = yard.findRest(yard.rubbish.filter(isAhead), seen, step);
    const food = yard.findRest(yard.food.filter(isAhead), seen, step);
    const ahead = [...rubbish, ...food].toSorted(
      (one, other) => one.x - other.x,
    );
    const [closest] = ahead;
    if (closest && closest.x < me.x + sight && closest.id !== topic) {
      topic = closest.id;
      const near = (seen as Pawn[]).filter(
        (other, index) =>
          index !== position && other.x > me.x - 1 && other.x < me.x + 4,
      );
      goal = chooseLane(
        rat.lane,
        ahead,
        near.map((other) => readRat(other).lane),
      );
      actsAt = step + drawInteger(random, 0, weakness.reaction);
      const isWrong = random() < weakness.clumsiness;
      wrongUntil = isWrong ? actsAt + wrongSteps : 0;
    }
    const missing = Math.sign(goal - rat.lane);
    const isWrong = step < wrongUntil;
    const target = seen.some((other, index) => {
      return index !== position && isPrey(me, other);
    });
    return {
      x: 0,
      z: step < actsAt ? 0 : isWrong ? -(missing || 1) : missing,
      jump: wantsToJump(me, rubbish),
      shove: target && random() < weakness.aggression,
    };
  };

  function wantsToJump(me: Pawn, rubbish: readonly Rubbish[]): boolean {
    const next = rubbish.find(
      ({ z, halfDepth }) => Math.abs(z - me.z) < halfDepth,
    );
    if (!next || next.kind === "BIN") return false;
    const error = errorFor(next.id);
    if (error === undefined) return false;
    const gap = next.x - next.halfWidth - me.x - ratBody.chest;
    return gap < bestJump + error;
  }
}

/** The closest things that lie next to each other, and those after them. */
function splitRows<Kind extends { readonly x: number }>(
  things: readonly Kind[],
): [next: Kind[], later: Kind[]] {
  const next = things.filter(({ x }) => x === things[0]?.x);
  const others = things.slice(next.length);
  return [next, others.filter(({ x }) => x === others[0]?.x)];
}

function isPrey(me: Pawn, other: Pawn): boolean {
  const distance = Math.hypot(other.x - me.x, other.z - me.z);
  if (distance > ratRace.bite.reach || other.x < me.x - 0.3) return false;
  return other.staggerSteps === 0 && readRat(other).place === 0;
}
