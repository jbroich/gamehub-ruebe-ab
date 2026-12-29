import {
  alleyPainters,
  findEmptySteps,
  findPainter,
  type Floor,
} from "../../shared/minigames/alley-painters.ts";
import { findDistance } from "../../shared/minigames/circle.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
} from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** So long, it runs on before it looks around again: at least, and at most. */
  readonly habit: readonly [least: number, most: number];
  /** By so much, it judges the paint in a direction wrongly. */
  readonly noise: number;
  /** How likely it wants to shove whoever is in reach, in every step. */
  readonly malice: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { habit: [22, 46], noise: 1.4, malice: 0.03 },
  AVERAGE: { habit: [15, 32], noise: 0.85, malice: 0.06 },
  STRONG: { habit: [8, 16], noise: 0.35, malice: 0.17 },
};

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.7;
/** So far, it looks for something to paint, in meters. */
const sight = 3.4;
const stride = 0.5;
/** Whoever turns around loses time, and the paint there is mostly its own. */
const turnCost = 0.12;
/** Nobody runs into somebody else on purpose, unless to shove them. */
const crowdCost = 0.35;

const directions = [-1, 0, 1].flatMap((x) =>
  [-1, 0, 1].flatMap((z) => (x === 0 && z === 0 ? [] : [{ x, z }])),
);

/** Plays Gassenmaler with nothing but the keys a player has. */
export function createAlleyPaintersBot(
  floor: Floor,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { habit, noise, malice } = weaknesses[strength];
  let course = { x: 0, z: 0 };
  let looksAt = 0;

  /** How much there is to paint in a direction, from 0 to 1. */
  function rate(
    me: Pawn,
    pawns: readonly Pawn[],
    direction: { x: number; z: number },
  ): number {
    const length = Math.hypot(direction.x, direction.z);
    const [x, z] = [direction.x / length, direction.z / length];
    const color = (findPainter(me, position) ?? position) + 1;
    const { trailRadius } = alleyPainters;
    let [found, most] = [0, 0];
    for (let way = stride; way <= sight; way += stride) {
      const weight = 1 - (0.6 * way) / sight;
      for (const aside of [-0.8, 0, 0.8]) {
        most += weight;
        const across = aside * trailRadius;
        const [placeX, placeZ] = [me.x + x * way, me.z + z * way];
        const isInside =
          Math.abs(placeX) < floor.halfWidth - bodyRadius + 0.1 &&
          Math.abs(placeZ) < floor.halfDepth - bodyRadius + 0.1;
        const cell = floor.findCell(placeX - z * across, placeZ + x * across);
        if (isInside && cell >= 0 && floor.colors[cell] !== color) {
          found += weight;
        }
      }
    }
    const isCrowded = pawns.some((pawn, index) => {
      if (index === position) return false;
      const [wayX, wayZ] = [pawn.x - me.x, pawn.z - me.z];
      const ahead = wayX * x + wayZ * z;
      return ahead > 0 && ahead < 2 && Math.abs(wayX * z - wayZ * x) < 0.9;
    });
    const turn = 1 - (course.x * x + course.z * z) / Math.SQRT2;
    return found / most - turnCost * turn - (isCrowded ? crowdCost : 0);
  }

  function findShove(me: Pawn, pawns: readonly Pawn[]): Input | undefined {
    if (me.shoveCoolDownSteps > 0 || me.staggerSteps > 0) return undefined;
    // Without paint in the bucket, there is nothing to gain.
    if (findEmptySteps(me) > 0) return undefined;
    const victim = pawns.find(
      (pawn, index) =>
        index !== position &&
        !pawn.firmSteps &&
        findPainter(pawn, index) !== position &&
        findDistance(me, pawn) < shoveRange,
    );
    if (!victim || random() > malice) return undefined;
    const distance = Math.max(0.01, findDistance(me, victim));
    return {
      x: Math.round((victim.x - me.x) / distance),
      z: Math.round((victim.z - me.z) / distance),
      jump: false,
      shove: true,
    };
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me) return idle;
    const shove = findShove(me, pawns);
    if (shove) return shove;
    const next = {
      x: me.x + course.x * 0.3,
      z: me.z + course.z * 0.3,
    };
    const isAtWall =
      (course.x !== 0 && Math.abs(next.x) > floor.halfWidth - bodyRadius) ||
      (course.z !== 0 && Math.abs(next.z) > floor.halfDepth - bodyRadius);
    // At a wall, it only takes a moment to notice.
    if (isAtWall) looksAt = Math.min(looksAt, step + 4);
    if (step >= looksAt) {
      const [least, most] = habit;
      looksAt = step + Math.round(least + (most - least) * random());
      const rated = directions.map((direction) => ({
        direction,
        rating: rate(me, pawns, direction) + noise * (random() - 0.5),
      }));
      const [best] = rated.toSorted((one, other) => other.rating - one.rating);
      if (best) course = best.direction;
    }
    return { ...idle, ...course };
  };
}
