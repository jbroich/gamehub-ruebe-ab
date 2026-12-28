import {
  backZ,
  findPlatform,
  frontZ,
  type Haul,
  loadingRamp,
  type Platform,
  type Ramp,
} from "../../shared/minigames/loading-ramp.ts";
import {
  bodyRadius,
  hasFallen,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** So many steps late, it notices what the others do. */
  readonly reaction: number;
  /** So many steps after a truck has shown up, it takes it seriously, roughly. */
  readonly carelessness: number;
  /** How likely it shoves in every step in which that would throw somebody off. */
  readonly aggression: number;
  /** How likely it does so just because it can. */
  readonly impatience: number;
  /** How likely it notices that somebody could throw it off. */
  readonly caution: number;
  /** How likely it jumps in every step in which a shove may come. */
  readonly agility: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 16,
    carelessness: 140,
    aggression: 0.03,
    impatience: 0.02,
    caution: 0.2,
    agility: 0.02,
  },
  AVERAGE: {
    reaction: 10,
    carelessness: 60,
    aggression: 0.035,
    impatience: 0.006,
    caution: 0.65,
    agility: 0.05,
  },
  STRONG: {
    reaction: 7,
    carelessness: 42,
    aggression: 0.07,
    impatience: 0.01,
    caution: 0.9,
    agility: 0.09,
  },
};

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.7;
/** About as far, somebody slides after a shove, */
const slideLength = 1.6;
/** and whoever shoved them stumbles after them. */
const lungeLength = 1.7;
const shortestMood = 0.5 * stepsPerSecond;
const longestMood = 1.4 * stepsPerSecond;
/** For whoever leads, a longer way is worth it, in meters. */
const leaderPull = 3;
const tolerance = 0.15;
/** So far before the edge, it takes off. */
const jumpDistance = 0.4;
/** Slower than this, nobody gets over a hole. */
const runningSpeed = 4;
const runUp = 1.4;
/** It keeps this distance to every edge while it only walks around. */
const respect = 0.45;

interface Place {
  readonly x: number;
  readonly z: number;
}

/** Plays Rampensau with nothing but the keys a player has. */
export function createLoadingRampBot(
  ramp: Ramp,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  const memory: (readonly Pawn[])[] = [];
  let rival: number | undefined;
  let detour = 0;
  let isCautious = true;
  let moodEndsAt = -Infinity;
  let runsUpUntil = -Infinity;
  /** By the step in which it happens. */
  const notices = new Map<number, number>();

  function changeMood(me: Pawn, pawns: readonly Pawn[], step: number): void {
    detour = 2.4 * random() - 1.2;
    isCautious = random() < weakness.caution;
    moodEndsAt = step + shortestMood + random() * (longestMood - shortestMood);
    const { leader } = ramp;
    let shortest = Infinity;
    rival = undefined;
    pawns.forEach((pawn, index) => {
      if (index === position || hasFallen(pawn)) return;
      const pull = index === leader ? leaderPull : 0;
      const way = findDistance(me, pawn) - pull + 1.5 * random();
      if (way >= shortest) return;
      shortest = way;
      rival = index;
    });
  }

  /** When it notices what a truck is up to. */
  function findNoticeStep(haul: Haul): number {
    const known = notices.get(haul.step);
    if (known !== undefined) return known;
    const delay = weakness.carelessness * (0.5 + random());
    const notice = haul.step - loadingRamp.announcedSteps + delay;
    notices.set(haul.step, notice);
    return notice;
  }

  /** The platforms that will still be there, as far as it has noticed. */
  function findGround(step: number): Platform[] {
    const leaving = ramp.details.hauls.filter(
      (haul) => haul.kind === "LEAVE" && step >= findNoticeStep(haul),
    );
    return ramp
      .platformsAt(step)
      .filter(
        ({ bay, z }) =>
          !leaving.some((haul) => haul.bay === bay) ||
          (z === 0 && isBackSince(bay, step)),
      );
  }

  /** Whether another truck has brought a platform back in the meantime. */
  function isBackSince(bay: number, step: number): boolean {
    const latest = ramp.details.hauls.findLast((haul) => haul.bay === bay);
    return latest?.kind === "ARRIVE" && step >= latest.step;
  }

  /** Walks to a place, and jumps where the ramp has a hole. */
  function walkOver(
    me: Pawn,
    goal: Place | undefined,
    ground: readonly Platform[],
    step: number,
  ): Input {
    if (!goal) return idle;
    const walk = walkTo(goal, me);
    if (me.y > 0 || walk.x === 0) return walk;
    // Whoever stood still has to take a run first.
    if (step < runsUpUntil) return { ...walk, x: -walk.x, z: 0 };
    const isAtHole = (way: number) =>
      !findPlatform({ x: me.x + walk.x * way, z: me.z }, ground);
    if (!isAtHole(jumpDistance)) return walk;
    const isFast = me.velocityX * walk.x > runningSpeed;
    if (!isFast && !isAtHole(0.1)) {
      if (isAtHole(-runUp)) return walk;
      runsUpUntil = step + 9;
      return { ...walk, x: -walk.x, z: 0 };
    }
    return { ...walk, jump: true };
  }

  /** Where it wants to go while it does not shove. */
  function chooseGoal(me: Pawn, other: Pawn, ground: readonly Platform[]) {
    const distance = Math.max(0.01, findDistance(me, other));
    const away = {
      x: (me.x - other.x) / distance,
      z: (me.z - other.z) / distance,
    };
    const isInReach = distance < shoveRange + 0.9;
    const isCornered = findRunway(me, away, ground) < slideLength;
    if (isInReach && isCornered && isCautious) {
      // Around the other one, back to where there is more room.
      const side = Math.sign(-me.z * away.x + detour) || 1;
      return {
        x: me.x - away.z * side * 1.4 - away.x * 0.3,
        z: me.z + away.x * side * 1.4 - me.z * 0.4,
      };
    }
    if (me.shoveCoolDownSteps > 0) {
      return { x: other.x + away.x * 2.4, z: other.z + away.z * 2.4 };
    }
    // From the wall, everybody shoves to the front.
    return { x: other.x + detour * 0.6, z: other.z - 1.1 };
  }

  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > weakness.reaction + 1) memory.shift();
    const me = pawns[position];
    if (!me || hasFallen(me)) return idle;
    const seen = memory[0] ?? pawns;
    if (step >= moodEndsAt) changeMood(me, seen, step);
    const ground = findGround(step);
    const mine = findPlatform(me, ground);
    if (!mine) return walkOver(me, findNearest(me, ground), ground, step);
    const other =
      rival === undefined ? undefined : foresee(seen[rival], pawns[rival]);
    if (!other || hasFallen(other)) {
      moodEndsAt = Math.min(moodEndsAt, step + 5);
      return walkTo({ x: mine.x, z: 0 }, me);
    }
    if (wantsToShove(me, other, ground)) return shoveAt(me, other);
    const isThreatened =
      findDistance(me, other) < shoveRange + 0.3 &&
      other.shoveCoolDownSteps === 0 &&
      me.shoveCoolDownSteps > 0;
    if (isThreatened && random() < weakness.agility) {
      return { ...idle, jump: true };
    }
    const goal = chooseGoal(me, other, ground);
    const home = findPlatform(goal, ground) ?? findNearest(goal, ground);
    const kept = home ? keepOn(home, goal, ground) : goal;
    return walkOver(me, kept, ground, step);
  };

  /** Everybody guesses where somebody will be who just runs on. */
  function foresee(seen: Pawn | undefined, now: Pawn | undefined) {
    if (!seen || !now || hasFallen(now)) return undefined;
    const seconds = weakness.reaction / stepsPerSecond;
    return {
      ...seen,
      x: seen.x + seen.velocityX * seconds,
      z: seen.z + seen.velocityZ * seconds,
    };
  }

  function wantsToShove(
    me: Pawn,
    other: Pawn,
    ground: readonly Platform[],
  ): boolean {
    const distance = findDistance(me, other);
    const isAble = me.shoveCoolDownSteps === 0 && me.staggerSteps === 0;
    if (!isAble || distance === 0 || distance > shoveRange) return false;
    const direction = {
      x: (other.x - me.x) / distance,
      z: (other.z - me.z) / distance,
    };
    // Whoever shoves stumbles on, and who thinks of that in time?
    const isRisky = findRunway(me, direction, ground) < lungeLength;
    if (isRisky && isCautious) return false;
    const isDecisive = findRunway(other, direction, ground) < slideLength;
    return random() < (isDecisive ? weakness.aggression : weakness.impatience);
  }
}

function findNearest(
  from: Place,
  ground: readonly Platform[],
): Platform | undefined {
  return ground.toSorted(
    (one, other) => Math.abs(one.x - from.x) - Math.abs(other.x - from.x),
  )[0];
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

function shoveAt(me: Pawn, other: Pawn): Input {
  const distance = findDistance(me, other);
  return {
    x: Math.round((other.x - me.x) / distance),
    z: Math.round((other.z - me.z) / distance),
    jump: false,
    shove: true,
  };
}

/** How far somebody can slide in a direction before the ground ends. */
function findRunway(
  from: Place,
  direction: Place,
  ground: readonly Platform[],
): number {
  const stride = 0.3;
  for (let way = stride; way <= slideLength; way += stride) {
    const place = {
      x: from.x + direction.x * way,
      z: from.z + direction.z * way,
    };
    // The wall holds everybody.
    if (place.z < backZ) return Infinity;
    if (!findPlatform(place, ground)) return way;
  }
  return Infinity;
}

/** The closest place on a platform that is not too close to an edge. */
function keepOn(
  home: Platform,
  goal: Place,
  ground: readonly Platform[],
): Place {
  const reach = loadingRamp.bayWidth / 2;
  const hasNext = (side: number) =>
    ground.some(({ bay }) => bay === home.bay + side);
  const left = home.x - reach + (hasNext(-1) ? 0 : respect);
  const right = home.x + reach - (hasNext(1) ? 0 : respect);
  return {
    x: Math.min(right, Math.max(left, goal.x)),
    z: Math.min(frontZ - respect, Math.max(backZ + bodyRadius, goal.z)),
  };
}

function findDistance(one: Place, other: Place): number {
  return Math.hypot(one.x - other.x, one.z - other.z);
}
