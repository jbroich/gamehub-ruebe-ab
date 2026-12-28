import {
  bodyRadius,
  hasFallen,
  hitStopSteps,
  type Input,
  type Pawn,
  shoveReach,
  stepsPerSecond,
} from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.65;

/**
 * Turns towards whoever is closest and shoves, all with one press of the keys.
 * Nothing if nobody is in reach, or if the pawn cannot shove at the moment.
 */
export function findShoveAtNearest(
  position: number,
  pawns: readonly Pawn[],
): Input | undefined {
  const me = pawns[position];
  if (!me || me.shoveCoolDownSteps > 0 || me.staggerSteps > 0) return undefined;
  const [nearest] = pawns
    .filter((pawn, index) => index !== position && !hasFallen(pawn))
    .map(({ x, z }) => {
      const way = { x: x - me.x, z: z - me.z };
      return { ...way, distance: Math.hypot(way.x, way.z) };
    })
    .filter(({ distance }) => distance > 0 && distance <= shoveRange)
    .toSorted((one, other) => one.distance - other.distance);
  if (!nearest) return undefined;
  return {
    x: Math.round(nearest.x / nearest.distance),
    z: Math.round(nearest.z / nearest.distance),
    jump: false,
    shove: true,
  };
}

/** How long a finger needs after the eye, in steps: at least, and at most. */
const reactions: Record<BotStrength, readonly [least: number, most: number]> = {
  WEAK: [11, 16],
  AVERAGE: [9, 12],
  STRONG: [6, 9],
};
/** How often somebody hesitates on top of that, and usually comes too late. */
const hesitation: Record<BotStrength, number> = {
  WEAK: 0.35,
  AVERAGE: 0.25,
  STRONG: 0.1,
};
const hesitationSteps = 11;
const reach = 2 * bodyRadius + shoveReach;
/** Somebody this much further away is still worth a try. */
const hope = 0.6;
/** Whoever was just shoved is left alone for so long, most of the time. */
const mercySteps = 2.5 * stepsPerSecond;
const mercy = 0.75;
/** So long, nobody forgets who has shoved somebody. */
const memorySteps = 10 * stepsPerSecond;
/** Whoever has not shoved anybody in that time is often left alone, too. */
const harmlessMercy = 0.5;
const harmlessPeace = 1.5 * stepsPerSecond;
/** How likely it pays somebody back in every step, for each of their blows. */
const revenge: Record<BotStrength, number> = {
  WEAK: 0.03,
  AVERAGE: 0.05,
  STRONG: 0.08,
};
/** A blow against oneself counts as much as so many against others. */
const ownPain = 2;
/** So much happens to everybody, and nobody has to be paid back for it. */
const forgiven = 4;
/**
 * After a shove, a bot has something else to do for so long, unless somebody has
 * gone too far. Otherwise one blow leads to the next one, until nobody plays the
 * game anymore.
 */
const calmSteps = 3 * stepsPerSecond;

/** Who has shoved whom lately, as everybody has seen it. */
class Reputation {
  #blows: { step: number; by: number; victim: number }[] = [];

  watch(pawns: readonly Pawn[], step: number): void {
    this.#blows = this.#blows.filter((blow) => step - blow.step < memorySteps);
    pawns.forEach(({ shovedBy, stopSteps }, victim) => {
      if (shovedBy === undefined || !stopSteps) return;
      const isKnown = this.#blows.some(
        (blow) => blow.victim === victim && step - blow.step <= hitStopSteps,
      );
      if (!isKnown) this.#blows.push({ step, by: shovedBy, victim });
    });
  }

  /** How much somebody deserves to be shoved, in the eyes of `judge`. */
  guiltOf(position: number, judge: number): number {
    return this.#blows
      .filter(({ by }) => by === position)
      .reduce((sum, { victim }) => sum + (victim === judge ? ownPain : 1), 0);
  }

  /** For how many steps somebody has been left alone. */
  peaceOf(position: number, step: number): number {
    const last = this.#blows.findLast(({ victim }) => victim === position);
    return last ? step - last.step : Infinity;
  }
}

/**
 * Lets a bot shove like a person. Its own rules only say when it would like to:
 * the shove comes a third of a second later, so it misses whoever is gone by
 * then. It spares whoever was just shoved, and whoever does nobody any harm. But
 * whoever shoves all the time gets it back. Whatever else the same key does in a
 * game, such as a kick against a machine, stays as it is.
 */
export function shoveLikePeople(
  steer: Autopilot,
  { position, strength, random }: BotOptions,
): Autopilot {
  const reputation = new Reputation();
  let plan: { target: number; at: number } | undefined;
  let calmUntil = 0;
  /** Until when it does not even think about somebody. */
  const sparedUntil = new Map<number, number>();

  function isSpared(target: number, step: number, pawnCount: number): boolean {
    // Two alone have nobody else to turn to.
    if (pawnCount <= 2) return false;
    if (step < (sparedUntil.get(target) ?? 0)) return true;
    const peace = reputation.peaceOf(target, step);
    if (peace < mercySteps && random() < mercy) {
      sparedUntil.set(target, step + mercySteps - peace);
      return true;
    }
    const isHarmless = reputation.guiltOf(target, position) === 0;
    if (!isHarmless || random() > harmlessMercy) return false;
    sparedUntil.set(target, step + harmlessPeace);
    return true;
  }

  function wantsRevenge(target: number): boolean {
    const guilt = reputation.guiltOf(target, position);
    const rage = Math.max(0, guilt - forgiven);
    return random() < rage * revenge[strength];
  }

  function planShove(target: number, step: number): void {
    const [least, most] = reactions[strength];
    const reaction = least + Math.floor(random() * (most - least + 1));
    const pause = random() < hesitation[strength] ? hesitationSteps : 0;
    plan = { target, at: step + reaction + pause };
  }

  return (pawns, step) => {
    const wish = steer(pawns, step);
    const me = pawns[position];
    reputation.watch(pawns, step);
    if (!me || hasFallen(me)) {
      plan = undefined;
      return wish;
    }
    if (!plan) {
      const target = findNearest(position, pawns, reach);
      if (target === undefined) return wish;
      const isCalm = step < calmUntil && pawns.length > 2;
      const isAble = me.shoveCoolDownSteps === 0 && me.staggerSteps === 0;
      const isWelcome =
        !isCalm && wish.shove && !isSpared(target, step, pawns.length);
      if (isWelcome || (isAble && wantsRevenge(target))) {
        planShove(target, step);
      }
    }
    if (!plan || step < plan.at) return { ...wish, shove: false };
    const { target } = plan;
    plan = undefined;
    const rival = pawns[target];
    const way = rival && { x: rival.x - me.x, z: rival.z - me.z };
    const distance = way ? Math.hypot(way.x, way.z) : Infinity;
    if (!way || hasFallen(rival) || distance > reach + hope) {
      return { ...wish, shove: false };
    }
    calmUntil = step + calmSteps * (0.7 + 0.6 * random());
    return {
      x: Math.round(way.x / (distance || 1)),
      z: Math.round(way.z / (distance || 1)),
      jump: wish.jump,
      shove: true,
    };
  };
}

function findNearest(
  position: number,
  pawns: readonly Pawn[],
  range: number,
): number | undefined {
  const me = pawns[position] as Pawn;
  const [nearest] = pawns
    .map((pawn, index) => ({
      index,
      isThere: index !== position && !hasFallen(pawn),
      distance: Math.hypot(pawn.x - me.x, pawn.z - me.z),
    }))
    .filter(({ isThere, distance }) => isThere && distance <= range)
    .toSorted((one, other) => one.distance - other.distance);
  return nearest?.index;
}
