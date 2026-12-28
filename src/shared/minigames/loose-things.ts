// Things that slide, fly and bounce, such as blocks of ice, potatoes and melons.
// Server and pages run the same code. So a page that knows how something took off
// also knows where it will be in every step, without another message.

import { round, stepsPerSecond } from "../movement.ts";

export interface Place {
  readonly x: number;
  /** For things, their lowest point. */
  readonly y: number;
  readonly z: number;
}

/** In meters per second. */
export interface Velocity {
  readonly velocityX: number;
  readonly velocityY: number;
  readonly velocityZ: number;
}

export interface LooseThing extends Place, Velocity {}

/** What something is made of. Seen from above, everything is round. */
export interface Material {
  /** In meters. */
  readonly radius: number;
  /** In meters per second squared. Less of it, and something hangs in the air. */
  readonly gravity: number;
  /** How quickly it slows down on the ground, in meters per second squared. */
  readonly friction: number;
  /** The share of its speed with which it comes back from the ground, */
  readonly bounce: number;
  /** and the share it keeps to the side when that happens. */
  readonly skid: number;
}

/** Slower than this, nobody would see that it still bounces. */
const slowestBounce = 0.8;
/** Each pass halves what is left of an overlap between several things. */
const separationPasses = 4;
/** Nothing slides for longer. Only a safety net. */
const longestSlide = 20 * stepsPerSecond;

/** Whether there is ground at a place. Without it, things fall. */
export type IsGround = (x: number, z: number) => boolean;

const everywhere: IsGround = () => true;

/** Moves something by one step, as if nothing else was there. */
export function moveThing<Thing extends LooseThing>(
  thing: Thing,
  material: Material,
  isGround: IsGround = everywhere,
): Thing {
  if (isResting(thing) && isGround(thing.x, thing.z)) return thing;
  let { velocityX, velocityY, velocityZ } = thing;
  const isSliding =
    thing.y === 0 && velocityY === 0 && isGround(thing.x, thing.z);
  if (isSliding) {
    const speed = Math.sqrt(velocityX * velocityX + velocityZ * velocityZ);
    const change = material.friction / stepsPerSecond;
    const share = speed <= change ? 0 : 1 - change / speed;
    velocityX *= share;
    velocityZ *= share;
  } else velocityY -= material.gravity / stepsPerSecond;
  const x = thing.x + velocityX / stepsPerSecond;
  const z = thing.z + velocityZ / stepsPerSecond;
  let y = thing.y + velocityY / stepsPerSecond;
  // Whatever is below the ground already has fallen into a hole.
  if (y <= 0 && !isSliding && thing.y >= 0 && isGround(x, z)) {
    y = 0;
    const upwards = -velocityY * material.bounce;
    velocityY = upwards < slowestBounce ? 0 : upwards;
    velocityX *= material.skid;
    velocityZ *= material.skid;
  }
  return {
    ...thing,
    x: round(x),
    y: round(y),
    z: round(z),
    velocityX: round(velocityX),
    velocityY: round(velocityY),
    velocityZ: round(velocityZ),
  };
}

export function isResting({
  y,
  velocityX,
  velocityY,
  velocityZ,
}: LooseThing): boolean {
  return y === 0 && velocityX === 0 && velocityY === 0 && velocityZ === 0;
}

/**
 * Lets things of the same material push each other, like balls on a table.
 * Things that fell below the ground are in nobody's way.
 * @param liveliness From 0, both stay together, to 1, nothing gets lost.
 */
export function collideThings<Thing extends LooseThing>(
  things: readonly Thing[],
  { radius }: Material,
  liveliness: number,
): Thing[] {
  const moved = things.map((thing) => ({ ...thing }) as Writable<Thing>);
  for (let pass = 0; pass < separationPasses; pass++) {
    let isTouching = false;
    moved.forEach((one, index) => {
      for (const other of moved.slice(index + 1)) {
        isTouching = collide(one, other, 2 * radius, liveliness) || isTouching;
      }
    });
    if (!isTouching) break;
  }
  return moved.map((thing, index) => {
    const before = things[index] as Thing;
    const hasChanged =
      thing.x !== before.x ||
      thing.z !== before.z ||
      thing.velocityX !== before.velocityX ||
      thing.velocityZ !== before.velocityZ;
    if (!hasChanged) return before;
    return {
      ...before,
      x: round(thing.x),
      z: round(thing.z),
      velocityX: round(thing.velocityX),
      velocityZ: round(thing.velocityZ),
    };
  });
}

type Writable<Thing> = { -readonly [Key in keyof Thing]: Thing[Key] };

/** Returns whether both touched. */
function collide(
  one: Writable<LooseThing>,
  other: Writable<LooseThing>,
  closest: number,
  liveliness: number,
): boolean {
  if (one.y < 0 || other.y < 0) return false;
  const wayX = other.x - one.x;
  const wayZ = other.z - one.z;
  const distance = Math.sqrt(wayX * wayX + wayZ * wayZ);
  if (distance >= closest) return false;
  // Exactly on top of each other, any direction is as good as the next one.
  const x = distance === 0 ? 1 : wayX / distance;
  const z = distance === 0 ? 0 : wayZ / distance;
  const overlap = (closest - distance) / 2;
  one.x -= x * overlap;
  one.z -= z * overlap;
  other.x += x * overlap;
  other.z += z * overlap;
  const approach =
    (one.velocityX - other.velocityX) * x +
    (one.velocityZ - other.velocityZ) * z;
  if (approach <= 0) return true;
  const push = (approach * (1 + liveliness)) / 2;
  one.velocityX -= x * push;
  one.velocityZ -= z * push;
  other.velocityX += x * push;
  other.velocityZ += z * push;
  return true;
}

/** How to throw something so that it arrives after exactly so many steps. */
export function throwAt(
  from: Place,
  to: Place,
  steps: number,
  gravity: number,
): Velocity {
  const perStep = stepsPerSecond / steps;
  // Gravity comes first in every step, so it counts once more than the steps.
  const pull = (gravity * (steps + 1)) / (2 * stepsPerSecond);
  return {
    velocityX: round((to.x - from.x) * perStep),
    velocityY: round((to.y - from.y) * perStep + pull),
    velocityZ: round((to.z - from.z) * perStep),
  };
}

/** Where something will be, step by step. It begins with where it is. */
export function predictPath<Thing extends LooseThing>(
  thing: Thing,
  material: Material,
  steps: number,
  isGround?: IsGround,
): Thing[] {
  const path = [thing];
  for (let step = 0; step < steps; step++) {
    path.push(moveThing(path.at(-1) as Thing, material, isGround));
  }
  return path;
}

/** Where something comes to rest if nothing gets in its way. */
export function predictRest<Thing extends LooseThing>(
  thing: Thing,
  material: Material,
  isGround?: IsGround,
): Thing {
  let last = thing;
  for (let step = 0; step < longestSlide && !isResting(last); step++) {
    last = moveThing(last, material, isGround);
    if (last.y < 0) return last;
  }
  return last;
}

/** With which speed something slides so far until it rests. */
export function findSlideSpeed(
  distance: number,
  { friction }: Material,
): number {
  // Something slows down before it moves, so in every step it gets a bit less
  // far than on paper. Half a step of friction makes up for that.
  return Math.sqrt(2 * friction * distance) + friction / (2 * stepsPerSecond);
}

/** Between two steps, things move evenly. */
export function placeOnPath(path: readonly Place[], steps: number): Place {
  const last = path.length - 1;
  const known = Math.min(last, Math.max(0, steps));
  const before = path[Math.floor(known)];
  const after = path[Math.ceil(known)];
  if (!before || !after) throw new Error("A path has to begin somewhere");
  return blendPlaces(before, after, known % 1);
}

export function blendPlaces(before: Place, after: Place, share: number): Place {
  return {
    x: before.x + (after.x - before.x) * share,
    y: before.y + (after.y - before.y) * share,
    z: before.z + (after.z - before.z) * share,
  };
}
