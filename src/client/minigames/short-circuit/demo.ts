import {
  createShortCircuitRules,
  findGoalSide,
  findPlate,
  findPlateCenter,
  findSchedule,
  floorHalfWidth,
  isAcross,
  shortCircuit,
  type ShortCircuitDetails,
} from "../../../shared/minigames/short-circuit.ts";
import {
  hasFallen,
  idle,
  type Input,
  type Pawn,
} from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

const { columnCount, rowCount } = shortCircuit;
const range = (count: number) => Array.from({ length: count }, (_, i) => i);

/** So many steps after each other, they set off. The way is narrow. */
const distanceSteps = 11;
/** From the edge of the floor, for whoever waits on the mat. */
const waitingPlace = floorHalfWidth + 0.75;

/** Whoever waits shifts from one foot to the other. All but the star. */
function fidget(step: number, habit: number): Input {
  const beat = (step + habit * 11) % 36;
  return { ...idle, z: beat < 2 ? 1 : beat >= 18 && beat < 20 ? -1 : 0 };
}

/** When something happens that a caption has to explain, in steps. */
interface Story {
  readonly seed: number;
  /** Somebody trusts the direct way. Nobody does if there are only two. */
  readonly shockedAt: number | undefined;
  /** The next plates light up. */
  readonly backAt: number;
  readonly shovedAt: number;
}

/**
 * The star remembers the way, and somebody else does not. On the way back, the
 * star shoves whoever stands in front of a live plate.
 */
export const demo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    const story = findStory(figureCount, star);
    const { seed, shockedAt, backAt, shovedAt } = story;
    const { rules, steer } = perform(figureCount, star, seed);
    const { darkAt } = findSchedule(rules.details.round);
    return {
      rules,
      steer,
      star,
      length: shovedAt + 65,
      captions: [
        { from: 0, text: "Merk dir, welche Platten heiß sind" },
        { from: darkAt, text: "Licht aus! Lauf außen rum" },
        ...(shockedAt === undefined
          ? []
          : [{ from: shockedAt, text: "Falsch getreten heißt gar" }]),
        { from: backAt, text: "Neue Platten, und alles zurück" },
        { from: shovedAt - 4, text: "Schubs wen auf eine heiße Platte" },
      ],
    };
  },
};

const stories = new Map<string, Story>();
/** In steps. Nobody watches for longer than fifteen seconds. */
const longest = 445;
/** In steps. So long, everybody needs to read a caption. */
const readable = 45;

/** Plays it in advance, until chance has made a good story of it. */
function findStory(figureCount: number, star: number): Story {
  const key = `${figureCount} ${star}`;
  const known = stories.get(key);
  if (known) return known;
  for (let seed = 1; ; seed++) {
    const story = rehearse(figureCount, star, seed);
    if (!story) continue;
    stories.set(key, story);
    return story;
  }
}

function rehearse(
  figureCount: number,
  star: number,
  seed: number,
): Story | undefined {
  const { rules, steer, findShove } = perform(figureCount, star, seed);
  const { darkAt } = findSchedule(rules.details.round);
  let { pawns } = rules;
  let shockedAt: number | undefined;
  let backAt = longest;
  for (let step = 1; step < longest; step++) {
    pawns = rules.step(pawns, steer(pawns, step), step);
    const { number, startsAt } = rules.details.round;
    if (number === 1) backAt = Math.min(backAt, startsAt);
    const fallenCount = pawns.filter(hasFallen).length;
    if (fallenCount > 0 && number === 0) shockedAt ??= step;
    const shovedAt = findShove();
    const isEnd = shovedAt !== undefined && step === shovedAt + 30;
    if (!isEnd) continue;
    // One was too slow in the head, one was shoved, and everybody else is fine.
    const isGood =
      !hasFallen(pawns[star] as Pawn) &&
      hasFallen(pawns[(star + figureCount - 1) % figureCount] as Pawn) &&
      fallenCount === (figureCount > 2 ? 2 : 1) &&
      (figureCount > 2
        ? hasFallen(pawns[(star + 1) % figureCount] as Pawn) &&
          shockedAt !== undefined &&
          shockedAt > darkAt + readable &&
          shockedAt < backAt - readable
        : shockedAt === undefined) &&
      shovedAt + 65 < longest;
    return isGood ? { seed, shockedAt, backAt, shovedAt } : undefined;
  }
  return undefined;
}

function perform(figureCount: number, star: number, seed: number) {
  const rules = createShortCircuitRules({
    figureCount,
    random: createRandom(seed),
  });
  const habitOf = (position: number) =>
    (position - star + figureCount) % figureCount;
  /** The first one believes in the direct way, and the last one is shoved. */
  const dreamer = figureCount > 2 ? 1 : -1;
  const victim = figureCount - 1;
  let live: readonly number[] = [];
  let shoveAt: number | undefined;

  /** Behind whoever stands in front of a live plate, until the way is free. */
  function steerBack(pawns: readonly Pawn[], position: number, step: number) {
    const { round } = rules.details;
    const side = findGoalSide(round);
    const pawn = pawns[position] as Pawn;
    const habit = habitOf(position);
    const first = side > 0 ? 0 : columnCount - 1;
    const row =
      range(rowCount).find((one) => live.includes(one * columnCount + first)) ??
      0;
    const { z } = findPlateCenter(row * columnCount);
    const mat = -side * waitingPlace;
    if (habit === victim && !hasFallen(pawn)) {
      return walkTo(pawn, mat, z);
    }
    if (habit !== 0) return fidget(step, habit);
    const { opensAt } = findSchedule(round);
    const target = pawns[(star + victim) % figureCount];
    if (shoveAt === undefined && step > opensAt && target) {
      shoveAt = step;
      return { ...idle, x: side, shove: true };
    }
    if (shoveAt !== undefined) {
      const costs = measureWays(live, side);
      const isResting = step < shoveAt + 24;
      return isResting ? idle : walkAlong(pawn, costs, side);
    }
    return walkTo(pawn, mat - side * 1.05, z);
  }

  return {
    rules,
    /** In which step the star shoved somebody, once that has happened. */
    findShove: () => shoveAt,
    steer(pawns: readonly Pawn[], step: number): Input[] {
      const { round, live: lit } = rules.details as ShortCircuitDetails;
      live = lit ?? live;
      const { opensAt } = findSchedule(round);
      const side = findGoalSide(round);
      const costs = measureWays(live, side);
      return pawns.map((pawn, position) => {
        const habit = habitOf(position);
        if (round.number > 0 && step >= round.startsAt) {
          return steerBack(pawns, position, step);
        }
        if (step <= opensAt + habit * distanceSteps) {
          return habit === 0 ? idle : fidget(step, habit);
        }
        if (isAcross(pawn, round)) {
          const isThere = pawn.x * side > waitingPlace;
          return isThere ? idle : { ...idle, x: side };
        }
        const isMistaken = habit === dreamer;
        return isMistaken ? { ...idle, x: side } : walkAlong(pawn, costs, side);
      });
    },
  };
}

function walkTo(pawn: Pawn, x: number, z: number): Input {
  const turn = (way: number) => (Math.abs(way) < 0.15 ? 0 : Math.sign(way));
  return { ...idle, x: turn(x - pawn.x), z: turn(z - pawn.z) };
}

/** How many plates it takes from each one to the goal. */
export function measureWays(live: readonly number[], side: number): number[] {
  const last = side > 0 ? columnCount - 1 : 0;
  const costs = range(columnCount * rowCount).map(() => Infinity);
  for (let pass = 0; pass < costs.length; pass++) {
    for (const plate of costs.keys()) {
      if (live.includes(plate)) continue;
      const isLast = plate % columnCount === last;
      const nearest = Math.min(
        ...neighborsOf(plate).map((next) => costs[next] ?? Infinity),
      );
      costs[plate] = isLast ? 1 : 1 + nearest;
    }
  }
  return costs;
}

/** From plate to plate, wherever it is shortest. */
export function walkAlong(
  pawn: Pawn,
  costs: readonly number[],
  side: number,
): Input {
  const plate = findPlate(pawn);
  const costOf = (one: number) => costs[one] ?? Infinity;
  const first = side > 0 ? 0 : columnCount - 1;
  const choices =
    plate === undefined
      ? range(rowCount).map((row) => row * columnCount + first)
      : neighborsOf(plate);
  const [next] = choices.toSorted((one, other) => costOf(one) - costOf(other));
  if (next === undefined) return idle;
  const here = plate === undefined ? undefined : findPlateCenter(plate);
  const isLeaving = plate !== undefined && costOf(plate) === 1;
  const there = findPlateCenter(next);
  const isTurn = here !== undefined && !isLeaving && here.x === there.x;
  const goal = isTurn ? here.x : isLeaving && here ? here.z : there.z;
  const missing = goal - (isTurn ? pawn.x : pawn.z);
  const isAligned = Math.abs(missing) < 0.3;
  if (isTurn) {
    return isAligned
      ? { ...idle, z: Math.sign(there.z - here.z) }
      : { ...idle, x: Math.sign(missing) };
  }
  return isAligned ? { ...idle, x: side } : { ...idle, z: Math.sign(missing) };
}

function neighborsOf(plate: number): number[] {
  const column = plate % columnCount;
  return [
    ...(column > 0 ? [plate - 1] : []),
    ...(column < columnCount - 1 ? [plate + 1] : []),
    ...[plate - columnCount, plate + columnCount],
  ].filter((next) => next >= 0 && next < columnCount * rowCount);
}
