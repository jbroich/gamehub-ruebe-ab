import {
  potatoCannon,
  type Cover,
  type Yard,
} from "../../shared/minigames/potato-cannon.ts";
import {
  bodyRadius,
  idle,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../../shared/movement.ts";
import { drawFrom, drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** So late, it notices what the others do. */
  reaction: number;
  /** A gunner aims up to this far next to where somebody will be, in meters. */
  aimError: number;
  /** Up to this much longer than necessary, a gunner looks before every shot. */
  hesitation: number;
  /** The share of potatoes that a runner notices in time. */
  alertness: number;
  /** So long, a runner stays behind a cover at most. */
  patience: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 11,
    aimError: 2.4,
    hesitation: 24,
    alertness: 0.65,
    patience: 24,
  },
  AVERAGE: {
    reaction: 9,
    aimError: 1.1,
    hesitation: 10,
    alertness: 0.8,
    patience: 12,
  },
  STRONG: {
    reaction: 7,
    aimError: 0.4,
    hesitation: 0,
    alertness: 0.95,
    patience: 7,
  },
};

/** Close enough to where it wants to be, in meters. */
const tolerance = 0.18;
/**
 * How much a gunner believes that somebody runs on. Not much, because everybody
 * turns or stops all the time, but whoever has been running straight on for a
 * while is an easy target.
 */
const foresight = { usual: 0.25, steady: 0.8 };
/** After so many steps in the same direction, somebody is easy to predict. */
const steadySteps = 14;
/** Nobody aims at the same thing forever. */
const longestTarget = 1.2 * stepsPerSecond;

export function createPotatoCannonBot(
  yard: Yard,
  options: BotOptions,
): Autopilot {
  const steer = yard.isGunner(options.position)
    ? createGunner(yard, options)
    : createRunner(yard, options);
  const { reaction } = weaknesses[options.strength];
  const memory: (readonly Pawn[])[] = [];
  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > reaction + 1) memory.shift();
    const me = pawns[options.position];
    if (!me) return idle;
    return steer(me, memory[0] ?? pawns, step);
  };
}

type Steer = (me: Pawn, remembered: readonly Pawn[], step: number) => Input;

/** Turns the barrel to whoever dares the most, and shoots. */
function createGunner(
  yard: Yard,
  { position, strength, random }: BotOptions,
): Steer {
  const { aimError, hesitation } = weaknesses[strength];
  const pivot = yard.pivotOf(position);
  let target = { position: -1, error: 0, until: 0 };
  let firesAt = 0;
  /** Where everybody runs, and since when. */
  const courses = new Map<number, { x: number; z: number; since: number }>();

  function watchCourses(pawns: readonly Pawn[], step: number): void {
    pawns.forEach(({ velocityX, velocityZ }, index) => {
      const [x, z] = [Math.sign(velocityX), Math.sign(velocityZ)];
      const before = courses.get(index);
      if (before?.x === x && before.z === z) return;
      courses.set(index, { x, z, since: step });
    });
  }

  function choose(pawns: readonly Pawn[], step: number): void {
    const exposed = [...pawns.keys()].filter((index) => {
      const pawn = pawns[index];
      return (
        pawn &&
        !yard.isGunner(index) &&
        pawn.staggerSteps === 0 &&
        !isHidden(yard, pivot, pawn, step)
      );
    });
    // Two of them share the work, and nobody is ever predictable.
    const ranked = exposed.toSorted(
      (one, other) => (pawns[other]?.x ?? 0) - (pawns[one]?.x ?? 0),
    );
    const favorites = ranked.slice(0, random() < 0.75 ? 1 : 3);
    const everybody = [...pawns.keys()].filter(
      (index) => !yard.isGunner(index),
    );
    // Without anybody to see, the cover has to go.
    const next = drawFrom(random, favorites.length > 0 ? favorites : everybody);
    target = {
      position: next,
      error: aimError * (random() + random() - 1),
      until: step + drawInteger(random, longestTarget / 3, longestTarget),
    };
  }

  return (me, pawns, step) => {
    const { fuse } = potatoCannon;
    watchCourses(pawns, step);
    if (me.shoveCoolDownSteps > 0) firesAt = step + hesitation * random();
    if (step >= target.until) choose(pawns, step);
    const prey = pawns[target.position];
    if (!prey || me.shoveCoolDownSteps > yard.reload - fuse) return idle;
    const distance = Math.hypot(prey.x - pivot.x, prey.z - pivot.z);
    const flight = distance / potatoCannon.potatoSpeed + fuse / stepsPerSecond;
    const since = courses.get(target.position)?.since ?? step;
    const isSteady = step - since > steadySteps;
    const trust = flight * (isSteady ? foresight.steady : foresight.usual);
    const aheadX = prey.x + prey.velocityX * trust;
    const aheadZ = prey.z + prey.velocityZ * trust;
    const wayX = Math.min(-0.5, aheadX - pivot.x);
    const wayZ = aheadZ + target.error - pivot.z;
    const length = Math.hypot(wayX, wayZ);
    // How far the shot would miss, seen from the cannon.
    const missing = me.facingX * wayZ - me.facingZ * wayX;
    const isAimed = Math.abs(missing) < 0.35;
    // Slows down in time, because the barrel turns faster and faster.
    const isClose = Math.abs(missing) / length < 0.05;
    const wish = -Math.sign(missing);
    const isPulsing = isClose && step % 3 !== 0;
    return {
      ...idle,
      z: isAimed && isClose ? 0 : isPulsing ? 0 : wish,
      jump: isAimed && me.shoveCoolDownSteps === 0 && step >= firesAt,
    };
  };
}

/** Whether something that still stands is between a cannon and somebody. */
function isHidden(
  yard: Yard,
  pivot: { x: number; z: number },
  pawn: Pawn,
  step: number,
): boolean {
  return yard.obstaclesAt(step - 1).some((cover) => {
    if (cover.x < pawn.x || cover.height < 1) return false;
    const share = (cover.x - pawn.x) / (pivot.x - pawn.x);
    const z = pawn.z + (pivot.z - pawn.z) * share;
    return Math.abs(z - cover.z) < cover.halfDepth;
  });
}

/** Waits behind something, and runs to the next thing while nobody looks. */
function createRunner(yard: Yard, { strength, random }: BotOptions): Steer {
  const weakness = weaknesses[strength];
  const lastColumn = potatoCannon.columns.length - 1;
  /** Where it wants to go. Behind the last column, that is the wall. */
  let goal: { x: number; z: number } | undefined;
  /** The column in front of which it hides, or -1 at the start. */
  let hidesBehind = -1;
  let waitsUntil = 0;
  let dodge = { until: 0, z: 0 };
  const noticed = new Map<string, boolean>();

  function choose(me: Pawn, step: number): void {
    const next = hidesBehind + 1;
    if (next > lastColumn) {
      goal = { x: potatoCannon.wallX + 1, z: drift(me.z, 2.5) };
      return;
    }
    const { crates } = yard.stateAt(step - 1);
    const near = yard.covers.filter(
      ({ column }, index) => column === next && (crates[index] ?? 0) > 0,
    );
    const x = (potatoCannon.columns[next] ?? 0) - 1;
    // Where nothing is left to hide behind, everybody only runs on.
    if (near.length === 0) goal = { x, z: drift(me.z, 2) };
    else goal = { x, z: pickCover(near, me, random()).z };
  }

  function drift(z: number, width: number): number {
    const limit = potatoCannon.halfDepth - 0.7;
    const wish = z + width * (random() - 0.5);
    return Math.min(limit, Math.max(-limit, wish));
  }

  /** Whether all gunners are busy with somebody else, or with reloading. */
  function isSafe(me: Pawn, pawns: readonly Pawn[]): boolean {
    return pawns.every((pawn, index) => {
      if (!yard.isGunner(index) || pawn.shoveCoolDownSteps > 12) return true;
      const pivot = yard.pivotOf(index);
      const [wayX, wayZ] = [me.x - pivot.x, me.z - pivot.z];
      const side = Math.abs(pawn.facingX * wayZ - pawn.facingZ * wayX);
      return side > 2.4;
    });
  }

  function watchOut(me: Pawn, step: number): void {
    for (const potato of yard.stateAt(step - 1).potatoes) {
      if (!noticed.has(potato.id)) {
        noticed.set(potato.id, random() < weakness.alertness);
      }
      if (!noticed.get(potato.id) || potato.x < me.x) continue;
      const seconds = (potato.x - me.x) / -potato.velocityX;
      const z = potato.z + potato.velocityZ * seconds;
      const isComing = Math.abs(z - me.z) < bodyRadius + 0.45;
      if (!isComing || seconds > 0.5 || step < dodge.until) continue;
      const side = Math.sign(me.z - z) || 1;
      const isBlocked = Math.abs(me.z + side) > potatoCannon.halfDepth - 0.5;
      dodge = { until: step + 9, z: isBlocked ? -side : side };
    }
  }

  return (me, pawns, step) => {
    if (me.staggerSteps > 0) {
      goal = undefined;
      hidesBehind = potatoCannon.columns.findLastIndex(
        (column) => column < me.x + 1.5,
      );
      waitsUntil = step + drawInteger(random, 6, 24);
      return idle;
    }
    watchOut(me, step);
    if (!goal) {
      if (step < waitsUntil && !isSafe(me, pawns)) return idle;
      choose(me, step);
    }
    if (!goal) return idle;
    const isThere =
      Math.abs(goal.x - me.x) < 0.3 && Math.abs(goal.z - me.z) < 0.3;
    if (isThere) {
      goal = undefined;
      hidesBehind++;
      waitsUntil = step + drawInteger(random, 2, weakness.patience);
      return idle;
    }
    const way = findWay(yard, me, goal, step);
    const isDodging = step < dodge.until;
    const isStuck = Math.hypot(me.velocityX, me.velocityZ) < 0.5;
    return {
      ...idle,
      x: way.x,
      z: isDodging ? dodge.z : way.z,
      jump: isStuck && random() < 0.08,
    };
  };
}

/** Straight to the goal, but around whatever stands in between. */
function findWay(
  yard: Yard,
  me: Pawn,
  goal: { x: number; z: number },
  step: number,
): { x: number; z: number } {
  const ahead = yard
    .obstaclesAt(step - 1)
    .filter(
      ({ x }) => x > me.x - bodyRadius && x < goal.x && x - me.x < widestLook,
    );
  const isFree = (z: number) =>
    Math.abs(z) <= potatoCannon.halfDepth - bodyRadius &&
    ahead.every(
      (cover) => Math.abs(z - cover.z) >= cover.halfDepth + bodyRadius,
    );
  const [missingX, missingZ] = [goal.x - me.x, goal.z - me.z];
  if (isFree(me.z)) {
    const isPassing = ahead.length > 0;
    return {
      x: Math.abs(missingX) < tolerance ? 0 : Math.sign(missingX),
      // Whoever turns too early gets caught on the corner.
      z: isPassing || Math.abs(missingZ) < tolerance ? 0 : Math.sign(missingZ),
    };
  }
  const gaps = ahead
    .flatMap(({ z, halfDepth }) => {
      const side = halfDepth + bodyRadius + 0.08;
      return [z - side, z + side];
    })
    .filter(isFree);
  const detour = (z: number) => Math.abs(z - me.z) + Math.abs(goal.z - z) / 2;
  const gap = gaps.toSorted((one, other) => detour(one) - detour(other))[0];
  const nearest = Math.min(...ahead.map(({ x }) => x));
  const isClose = nearest - me.x < potatoCannon.cover.halfWidth + bodyRadius;
  return { x: isClose ? 0 : 1, z: Math.sign((gap ?? 0) - me.z) };
}

/** As far as it looks for something in its way, in meters. */
const widestLook = 1.7;

/** Mostly the closest one, but not all of them the same. */
function pickCover(covers: readonly Cover[], me: Pawn, mood: number): Cover {
  const sorted = covers.toSorted(
    (one, other) => Math.abs(one.z - me.z) - Math.abs(other.z - me.z),
  );
  const cover = sorted[mood < 0.7 ? 0 : sorted.length - 1];
  if (!cover) throw new Error("There is nothing to hide behind");
  return cover;
}
