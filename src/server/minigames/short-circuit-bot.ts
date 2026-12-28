import {
  type CircuitRound,
  findGoalSide,
  findPlate,
  findPlateCenter,
  findSchedule,
  floorHalfWidth,
  isAcross,
  shortCircuit,
  type ShortCircuitDetails,
} from "../../shared/minigames/short-circuit.ts";
import {
  hasFallen,
  idle,
  type Input,
  type Pawn,
} from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import { findShoveAtNearest } from "./bot-shove.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How likely it gets a plate wrong, if ten of them are live. */
  forgetfulness: number;
  /** So long it hesitates at most before it dares to go. */
  hesitation: number;
  /** How likely it uses a chance to shove, in every step. */
  aggression: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { forgetfulness: 0.03, hesitation: 28, aggression: 0.008 },
  AVERAGE: { forgetfulness: 0.018, hesitation: 20, aggression: 0.012 },
  STRONG: { forgetfulness: 0.009, hesitation: 12, aggression: 0.02 },
};

const { columnCount, rowCount, plateSize } = shortCircuit;
/** Without a memory of it, a plate is as dangerous as this. */
const unknownDanger = 0.4;
/** So many plates more it walks rather than stepping on one that may be live. */
const fear = 40;
/** Close enough to the middle of a plate to go on to the next one. */
const tolerance = 0.35;
/** Slower than this, in meters per second, somebody is in the way. */
const standing = 1;
/** Then it tries something else after so many steps. */
const patience = 8;

/** Remembers the plates like a human, and walks with nothing but the keys. */
export function createShortCircuitBot(
  rules: { readonly details: ShortCircuitDetails },
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  /** How dangerous it believes every plate to be, from 0 to 1. */
  let dangers: number[] = [];
  let way: Way | undefined;
  let knownRound = -1;
  let goesAt = 0;
  /** Who is already out, by position. */
  const gone = new Set<number>();
  let stuckSteps = 0;

  /** Looks at the floor once in every round, as long as it is lit. */
  function look(round: CircuitRound, live?: readonly number[]): void {
    knownRound = round.number;
    way = undefined;
    goesAt =
      findSchedule(round).opensAt + drawInteger(random, 0, weakness.hesitation);
    dangers = Array.from({ length: rowCount * columnCount }, (_, plate) => {
      // Whoever takes over later has not seen anything.
      if (!live) return unknownDanger;
      // The more plates are live, the more of them are remembered wrongly.
      const mistakes = (weakness.forgetfulness * live.length) / 10;
      return live.includes(plate) === random() < mistakes ? 0 : 1;
    });
  }

  /** Whoever stands on a plate and is still there has proved something. */
  function watch(pawns: readonly Pawn[]): void {
    const learn = (plate: number | undefined, danger: number) => {
      if (plate === undefined || dangers[plate] === danger) return;
      dangers[plate] = danger;
      way = undefined;
    };
    pawns.forEach((pawn, index) => {
      const isGone = hasFallen(pawn);
      const wasGone = gone.has(index);
      if (isGone) gone.add(index);
      // Where somebody was lost in an earlier round says nothing about this one.
      if (!wasGone) learn(findPlate(pawn), isGone ? 1 : 0);
    });
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me || hasFallen(me)) return idle;
    const { round, live } = rules.details;
    const isNew = round.number !== knownRound;
    if (isNew && (live || step > findSchedule(round).opensAt)) {
      look(round, live);
    }
    if (round.number !== knownRound) return idle;
    watch(pawns);
    if (step <= goesAt) return idle;
    const push = findShoveAtNearest(position, pawns);
    if (push && random() < weakness.aggression) return push;
    const goalSide = findGoalSide(round);
    if (isAcross(me, round)) return makeRoom(me, goalSide);
    const isStanding = Math.hypot(me.velocityX, me.velocityZ) < standing;
    stuckSteps = isStanding ? stuckSteps + 1 : Math.max(0, stuckSteps - 1);
    way ??= findWay(dangers, goalSide);
    const walk = walkAlong(me, way);
    if (stuckSteps < patience) return walk;
    // Two who want to pass each other would push until the time is up.
    if (findPlate(me) !== undefined) return push ?? walk;
    if (walk.z === 0) return walk;
    return { ...walk, x: me.facingZ > 0 ? goalSide : -goalSide };
  };
}

/** For every plate, what it costs to get from there to the goal. */
interface Way {
  readonly goalSide: number;
  readonly costs: readonly number[];
}

function findWay(dangers: readonly number[], goalSide: number): Way {
  const costs = dangers.map(() => Infinity);
  // Nobody has to turn around more often than there are rows.
  for (let pass = 0; pass < 2 * rowCount; pass++) {
    dangers.forEach((danger, plate) => {
      const ahead = neighborsOf(plate).map((next) => costs[next]);
      const isLast = isInLastColumn(plate, goalSide);
      const rest = Math.min(isLast ? 0 : Infinity, ...(ahead as number[]));
      costs[plate] = 1 + fear * danger + rest;
    });
  }
  return { goalSide, costs };
}

function walkAlong(me: Pawn, { goalSide, costs }: Way): Input {
  const costOf = (plate: number) => costs[plate] ?? Infinity;
  const plate = findPlate(me);
  if (plate === undefined) {
    // From the mat, the way to the first plate counts as well.
    const firstColumn = goalSide > 0 ? 0 : columnCount - 1;
    const entries = Array.from({ length: rowCount }, (_, row) => ({
      center: findPlateCenter(row * columnCount + firstColumn),
      cost: costOf(row * columnCount + firstColumn),
    }));
    const detourOf = (z: number) => Math.abs(z - me.z) / plateSize;
    const [entry] = entries.toSorted(
      (one, other) =>
        one.cost +
        detourOf(one.center.z) -
        other.cost -
        detourOf(other.center.z),
    );
    return entry ? walkInRow(me, entry.center.z, goalSide) : idle;
  }
  const here = findPlateCenter(plate);
  const [next] = neighborsOf(plate).toSorted(
    (one, other) => costOf(one) - costOf(other),
  );
  const isAtEnd = isInLastColumn(plate, goalSide);
  if (next === undefined || (isAtEnd && costOf(next) >= costOf(plate) - 1)) {
    return walkInRow(me, here.z, goalSide);
  }
  const there = findPlateCenter(next);
  if (there.z === here.z) return walkInRow(me, here.z, there.x - here.x);
  const missing = here.x - me.x;
  return Math.abs(missing) > tolerance
    ? { ...idle, x: Math.sign(missing) }
    : { ...idle, z: Math.sign(there.z - here.z) };
}

/** First into the middle of the row and then along it, to cut no corner. */
function walkInRow(me: Pawn, z: number, direction: number): Input {
  const missing = z - me.z;
  return Math.abs(missing) > tolerance
    ? { ...idle, z: Math.sign(missing) }
    : { ...idle, x: Math.sign(direction) };
}

/** For those who are still on their way. */
function makeRoom(me: Pawn, goalSide: number): Input {
  const inside = me.x * goalSide - floorHalfWidth;
  return inside < 1.4 ? { ...idle, x: goalSide } : idle;
}

function neighborsOf(plate: number): number[] {
  const column = plate % columnCount;
  const isInside = (next: number) => next >= 0 && next < rowCount * columnCount;
  return [
    ...(column > 0 ? [plate - 1] : []),
    ...(column < columnCount - 1 ? [plate + 1] : []),
    ...[plate - columnCount, plate + columnCount].filter(isInside),
  ];
}

function isInLastColumn(plate: number, goalSide: number): boolean {
  return plate % columnCount === (goalSide > 0 ? columnCount - 1 : 0);
}
