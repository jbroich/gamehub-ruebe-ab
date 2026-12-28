// Fasshockey: two teams, one barrel and the ice of the cold store. There are no
// sticks, everybody uses what they have. A barrel rolls as if there was no
// tomorrow, but only to its side. Whoever wants it to go lengthwise has to push.

import {
  bodyRadius,
  createPawn,
  idle,
  movePawns,
  round,
  shoveCoolDown,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import type { Random } from "../random.ts";
import { packKeys } from "../vehicle.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { sineOfTurns } from "./trigonometry.ts";

/** Every number of the rules. Lengths are in meters, speeds in meters per second. */
export const barrelHockey = {
  seconds: 40,
  /** If nobody leads by then, the next goal wins. But not forever. */
  overtimeSeconds: 8,
  /** With so many, nobody has to wait for the end. */
  goalsToWin: 5,
  /** In the last seconds, every goal counts twice. So no lead is safe. */
  doubleSeconds: 10,
  halfDepth: 3.4,
  /** Half of the opening between the posts. */
  goalHalfWidth: 2.4,
  goalDepth: 1.7,
  postRadius: 0.14,
  barrel: {
    /** From its middle to the middle of the circle around each of its ends. */
    halfLength: 0.42,
    radius: 0.42,
    /** Compared to somebody of the gang. */
    weight: 1.3,
    /** What slows it down, in meters per second squared. */
    rollingFriction: 1.1,
    slidingFriction: 7,
    /** In turns per second squared. */
    turningFriction: 0.9,
    fastestTurn: 1.6,
    /** What is left of its speed after it hit a wall, */
    wallBounce: 0.62,
    /** and after it hit somebody. */
    bodyBounce: 0.25,
  },
  /** How fast a shove makes it. */
  kickSpeed: 11,
  /** So far, a shove reaches beyond the body. */
  kickReach: 0.75,
  /** Cosine of the largest angle between the face and the barrel. */
  kickSpread: 0.35,
  /** Whoever is in the way of a barrel this fast gets flattened. */
  flattenSpeed: 6.2,
  flattenSteps: 20,
  /** After a goal, everybody has so many steps until the next barrel comes. */
  pauseSteps: 40,
  /** It comes from so far above. */
  dropHeight: 9,
  dropGravity: 34,
  /** So far from the middle, on the side of whoever has just scored. */
  dropDistance: 1.4,
} as const;

const halfWidths: Readonly<Record<number, number>> = { 4: 6.1, 6: 7.2 };
export const lastStep = barrelHockey.seconds * stepsPerSecond;
export const doubleStep =
  lastStep - barrelHockey.doubleSeconds * stepsPerSecond;
const overtimeStep = lastStep + barrelHockey.overtimeSeconds * stepsPerSecond;
/**
 * A fast barrel is hard to hit, and with a slow connection it is not quite where
 * a page shows it. So whoever shoves these steps too early or too late still
 * hits it. In this order, because the present counts most.
 */
const kickLeeway = [0, -2, 2, -4, 4];
/** Nobody has ever seen more goals in one round. */
const knownDrops = 16;

/** 0 plays from the left to the right, 1 the other way around. */
export type TeamNumber = 0 | 1;

/** Everything there is to know about the barrel. */
export interface Barrel {
  readonly x: number;
  /** Its lowest point. */
  readonly y: number;
  readonly z: number;
  readonly velocityX: number;
  readonly velocityY: number;
  readonly velocityZ: number;
  /** Where its axle points, in full turns. At 0 along z, at a quarter along x. */
  readonly turns: number;
  /** In turns per second. */
  readonly spin: number;
  /** How far it has rolled, in meters. */
  readonly rolled: number;
  /** How many barrels there were before this one. */
  readonly number: number;
  /** Since it went into a goal, or 0 as long as it did not. */
  readonly restSteps: number;
  /** Who has touched it last, or -1. */
  readonly touchedBy: number;
}

export interface Goal {
  readonly step: number;
  readonly team: TeamNumber;
  /** Who has touched the barrel last, or -1. */
  readonly by: number;
  readonly worth: number;
}

/** What pages have to know. The barrel itself is with the first pawn. */
export interface BarrelHockeyDetails {
  figureCount: number;
  /** How the axle of every new barrel points, one after the other. */
  drops: readonly number[];
  goals: readonly Goal[];
}

/** The first pawn carries the barrel, so that every step follows from the pawns. */
export function readBarrel(pawns: readonly Pawn[]): Barrel {
  const { gauges, marks } = pawns[0]?.ride ?? { gauges: [], marks: [] };
  const [x = 0, y = 0, z = 0, velocityX = 0, velocityY = 0] = gauges;
  const [velocityZ = 0, turns = 0, spin = 0, rolled = 0] = gauges.slice(5);
  const [, number = 0, restSteps = 0, touchedBy = -1] = marks;
  return {
    x,
    y,
    z,
    velocityX,
    velocityY,
    velocityZ,
    turns,
    spin,
    rolled,
    number,
    restSteps,
    touchedBy,
  };
}

/** Gives everybody their keys, for the guesses of the pages, and one the barrel. */
function packRide(barrel: Barrel | undefined, input: Input): Pawn["ride"] {
  if (!barrel) return { gauges: [], marks: [packKeys(input)] };
  return {
    gauges: [
      barrel.x,
      barrel.y,
      barrel.z,
      barrel.velocityX,
      barrel.velocityY,
      barrel.velocityZ,
      barrel.turns,
      barrel.spin,
      barrel.rolled,
    ].map(round),
    marks: [packKeys(input), barrel.number, barrel.restSteps, barrel.touchedBy],
  };
}

/** The direction of its axle, with a length of 1. */
export function axleOf({ turns }: Pick<Barrel, "turns">) {
  return { x: sineOfTurns(turns), z: sineOfTurns(turns + 0.25) };
}

export function findTeam(position: number, figureCount: number): TeamNumber {
  return position < figureCount / 2 ? 0 : 1;
}

/** The ice, its goals and everything that slides on it. */
export class Rink {
  readonly halfWidth: number;
  /** Whatever the server says from now on, this is what counts. */
  details: BarrelHockeyDetails;
  readonly #arena: Arena;

  constructor(details: BarrelHockeyDetails) {
    const halfWidth = halfWidths[details.figureCount];
    if (!halfWidth) {
      throw new RangeError(`${details.figureCount} are no two teams`);
    }
    this.details = details;
    this.halfWidth = halfWidth;
    const { halfDepth } = barrelHockey;
    this.#arena = { halfWidth, halfDepth, edge: "WALL" };
  }

  teamOf(position: number): TeamNumber {
    return findTeam(position, this.details.figureCount);
  }

  countGoals(team: TeamNumber): number {
    return this.details.goals.reduce(
      (sum, goal) => sum + (goal.team === team ? goal.worth : 0),
      0,
    );
  }

  /** How a barrel comes from above. @param side Below 0 on the left side. */
  drop(number: number, side: number): Barrel {
    const { dropDistance, dropHeight } = barrelHockey;
    return {
      x: side * dropDistance,
      y: dropHeight,
      z: 0,
      velocityX: 0,
      velocityY: 0,
      velocityZ: 0,
      turns: this.details.drops[number % knownDrops] ?? 0,
      spin: 0,
      rolled: 0,
      number,
      restSteps: 0,
      touchedBy: -1,
    };
  }

  /** Which goal the barrel is in, by the team that has scored there. */
  findGoal({ x }: Barrel): TeamNumber | undefined {
    if (Math.abs(x) <= this.halfWidth + barrelHockey.barrel.radius) {
      return undefined;
    }
    return x > 0 ? 0 : 1;
  }

  /** Moves everything by one step. Pages run it, too. */
  readonly move: MovePawns = (pawns, inputs) => {
    const wishes = pawns.map((_, position) => {
      const input = inputs[position] ?? idle;
      // Everybody is shown at the same moment here, so nobody saw the past.
      return { ...input, seenPawns: undefined };
    });
    const moved = movePawns(pawns, wishes, this.#arena).map((pawn) => ({
      ...pawn,
    }));
    let barrel = this.#slide(readBarrel(pawns));
    barrel = this.#kick(barrel, pawns, moved);
    barrel = this.#bump(barrel, moved);
    barrel = this.#keepInside(barrel);
    return moved.map((pawn, position) => ({
      ...pawn,
      x: round(pawn.x),
      z: round(pawn.z),
      velocityX: round(pawn.velocityX),
      velocityZ: round(pawn.velocityZ),
      ride: packRide(
        position === 0 ? barrel : undefined,
        wishes[position] as Input,
      ),
    }));
  };

  /** What it does as long as nobody touches it. */
  #slide(barrel: Barrel): Barrel {
    const { barrel: kind, pauseSteps, dropGravity } = barrelHockey;
    if (barrel.restSteps >= pauseSteps) {
      return this.drop(barrel.number + 1, barrel.x > 0 ? -1 : 1);
    }
    if (barrel.y > 0) {
      const velocityY = barrel.velocityY - dropGravity / stepsPerSecond;
      const y = barrel.y + velocityY / stepsPerSecond;
      if (y > 0) return { ...barrel, y, velocityY };
      // Once it bounces, but not worth mentioning.
      const isLoud = velocityY < -4;
      return { ...barrel, y: 0, velocityY: isLoud ? 2.6 : 0 };
    }
    if (barrel.velocityY > 0) return { ...barrel, y: 0.01 };
    // Whatever is in a goal stays there.
    const isResting =
      barrel.restSteps > 0 || this.findGoal(barrel) !== undefined;
    const grip = isResting ? 0.86 : 1;
    const axle = axleOf(barrel);
    const { velocityX, velocityZ } = barrel;
    const along = velocityX * axle.x + velocityZ * axle.z;
    const across = velocityX * axle.z - velocityZ * axle.x;
    const slide = slowDown(along, kind.slidingFriction);
    const roll = slowDown(across, kind.rollingFriction);
    const nextX = (axle.x * slide + axle.z * roll) * grip;
    const nextZ = (axle.z * slide - axle.x * roll) * grip;
    const spin = slowDown(barrel.spin, kind.turningFriction);
    return {
      ...barrel,
      x: barrel.x + nextX / stepsPerSecond,
      z: barrel.z + nextZ / stepsPerSecond,
      velocityX: nextX,
      velocityZ: nextZ,
      turns: barrel.turns + spin / stepsPerSecond,
      spin,
      rolled: barrel.rolled + roll / stepsPerSecond,
      restSteps: isResting ? barrel.restSteps + 1 : 0,
    };
  }

  /** Whoever shoves in front of the barrel sends it off to where they look. */
  #kick(
    barrel: Barrel,
    before: readonly Pawn[],
    moved: readonly Pawn[],
  ): Barrel {
    if (barrel.y > 0.5 || barrel.restSteps > 0) return barrel;
    let kicked = barrel;
    moved.forEach((pawn, position) => {
      const hasShoved =
        pawn.shoveCoolDownSteps === shoveCoolDown &&
        (before[position]?.shoveCoolDownSteps ?? 0) < shoveCoolDown;
      if (!hasShoved || pawn.y > 1) return;
      const { kickReach, kickSpread, kickSpeed, barrel: kind } = barrelHockey;
      const reach = bodyRadius + kind.radius + kickReach;
      const contact = kickLeeway
        .map((steps) => findContact(goOn(kicked, steps), pawn))
        .find(
          ({ x, z, distance }) =>
            distance <= reach &&
            x * pawn.facingX + z * pawn.facingZ >= kickSpread,
        );
      if (!contact) return;
      // Most of it goes to where they look, the rest to where it is.
      const wayX = pawn.facingX * 0.7 + contact.x * 0.3;
      const wayZ = pawn.facingZ * 0.7 + contact.z * 0.3;
      const length = Math.sqrt(wayX * wayX + wayZ * wayZ);
      // It does not get any faster than that, however many are at it.
      const speed =
        (kicked.velocityX * wayX + kicked.velocityZ * wayZ) / length;
      const missing = Math.max(0, kickSpeed - Math.max(speed, -3));
      kicked = {
        ...push(
          kicked,
          contact.at,
          (wayX / length) * missing,
          (wayZ / length) * missing,
        ),
        touchedBy: position,
      };
    });
    return kicked;
  }

  /** Bodies push the barrel, and a fast barrel does the same with bodies. */
  #bump(barrel: Barrel, pawns: Pawn[]): Barrel {
    const { barrel: kind, flattenSpeed, flattenSteps } = barrelHockey;
    if (barrel.y > 1 || barrel.restSteps > 0) return barrel;
    const pawnShare = kind.weight / (1 + kind.weight);
    let bumped = barrel;
    pawns.forEach((pawn, position) => {
      // Whoever jumps gets over it.
      if (pawn.y > 2 * kind.radius) return;
      const contact = findContact(bumped, pawn);
      const overlap = bodyRadius + kind.radius - contact.distance;
      if (overlap <= 0) return;
      const { x, z, at } = contact;
      pawn.x -= x * overlap * pawnShare;
      pawn.z -= z * overlap * pawnShare;
      const rest = overlap * (1 - pawnShare);
      bumped = { ...bumped, x: bumped.x + x * rest, z: bumped.z + z * rest };
      // How fast the barrel comes closer, without what the pawn does.
      const threat = -(bumped.velocityX * x + bumped.velocityZ * z);
      const isFlattened = threat > flattenSpeed && pawn.staggerSteps === 0;
      const approach = pawn.velocityX * x + pawn.velocityZ * z + threat;
      if (approach <= 0) return;
      const change = approach * (1 + kind.bodyBounce);
      const toBarrel = change * (isFlattened ? 0.18 : 1 - pawnShare * 0.55);
      const toPawn = change * (isFlattened ? 0.8 : pawnShare * 0.55);
      // Whoever only got in the way has not done anything. But whoever pushes it
      // to the right side has.
      const pushed = pawn.velocityX * (this.teamOf(position) === 0 ? 1 : -1);
      const isPushing = x * pawn.velocityX > 0 && pushed > 1.5;
      bumped = {
        ...push(bumped, at, x * toBarrel, z * toBarrel),
        touchedBy: isPushing ? position : bumped.touchedBy,
      };
      pawn.velocityX -= x * toPawn;
      pawn.velocityZ -= z * toPawn;
      if (isFlattened) pawn.staggerSteps = flattenSteps;
    });
    return bumped;
  }

  /** Both ends stay away from the boards, except between the posts. */
  #keepInside(barrel: Barrel): Barrel {
    const { halfDepth, goalHalfWidth, goalDepth, postRadius } = barrelHockey;
    const { radius, wallBounce } = barrelHockey.barrel;
    let inside = barrel;
    const pushOut = (at: number, x: number, z: number, overlap: number) => {
      if (overlap <= 0) return;
      const speed = -speedAt(inside, at, x, z);
      const moved = {
        ...inside,
        x: inside.x + x * overlap,
        z: inside.z + z * overlap,
      };
      const change = speed > 0 ? speed * (1 + wallBounce) : 0;
      inside = push(moved, at, x * change, z * change);
    };
    for (const at of [-1, 1]) {
      const end = endOf(inside, at);
      const isInGoal = Math.abs(end.x) > this.halfWidth;
      const sideZ = isInGoal ? goalHalfWidth : halfDepth;
      pushOut(at, 0, -Math.sign(end.z), Math.abs(end.z) + radius - sideZ);
      const isBetween = Math.abs(end.z) < goalHalfWidth;
      const sideX = this.halfWidth + (isBetween ? goalDepth : 0);
      pushOut(at, -Math.sign(end.x), 0, Math.abs(end.x) + radius - sideX);
    }
    for (const sideX of [-1, 1]) {
      for (const sideZ of [-1, 1]) {
        const post = { x: sideX * this.halfWidth, z: sideZ * goalHalfWidth };
        const { x, z, at, distance } = findContact(inside, post);
        pushOut(at, x, z, radius + postRadius - distance);
      }
    }
    const { fastestTurn } = barrelHockey.barrel;
    const spin = Math.min(fastestTurn, Math.max(-fastestTurn, inside.spin));
    return { ...inside, spin };
  }
}

/** Where it was or will be a few steps from now, if nobody touches it. */
function goOn(barrel: Barrel, steps: number): Barrel {
  const seconds = steps / stepsPerSecond;
  return {
    ...barrel,
    x: barrel.x + barrel.velocityX * seconds,
    z: barrel.z + barrel.velocityZ * seconds,
  };
}

/** Somewhere on the axle. @param at From -1, one end, to 1, the other one. */
function endOf(barrel: Barrel, at: number): { x: number; z: number } {
  const axle = axleOf(barrel);
  const { halfLength } = barrelHockey.barrel;
  return {
    x: barrel.x + axle.x * halfLength * at,
    z: barrel.z + axle.z * halfLength * at,
  };
}

/** The shortest way from somewhere to the axle, and where it meets it. */
export function findContact(
  barrel: Barrel,
  { x, z }: { readonly x: number; readonly z: number },
) {
  const axle = axleOf(barrel);
  const { halfLength } = barrelHockey.barrel;
  const along = (x - barrel.x) * axle.x + (z - barrel.z) * axle.z;
  const at = Math.min(1, Math.max(-1, along / halfLength));
  const place = endOf(barrel, at);
  const way = { x: place.x - x, z: place.z - z };
  const distance = Math.sqrt(way.x * way.x + way.z * way.z);
  if (distance === 0) return { x: 1, z: 0, at, distance };
  return { x: way.x / distance, z: way.z / distance, at, distance };
}

const fullTurn = 2 * Math.PI;

/** How fast a place on the axle moves in a direction. */
function speedAt(barrel: Barrel, at: number, x: number, z: number): number {
  const axle = axleOf(barrel);
  const reach = barrelHockey.barrel.halfLength * at * barrel.spin * fullTurn;
  // More turns lead from z to x.
  return (
    (barrel.velocityX + axle.z * reach) * x +
    (barrel.velocityZ - axle.x * reach) * z
  );
}

/** Changes its speed. Whatever hits one of its ends also turns it. */
function push(barrel: Barrel, at: number, x: number, z: number): Barrel {
  const axle = axleOf(barrel);
  const { halfLength, radius } = barrelHockey.barrel;
  const reach = halfLength * at;
  // What it takes to turn a barrel, compared to its weight
  const inertia = (halfLength + radius) ** 2 / 2.2;
  const turn = (reach * (x * axle.z - z * axle.x)) / inertia;
  return {
    ...barrel,
    velocityX: barrel.velocityX + x,
    velocityZ: barrel.velocityZ + z,
    spin: barrel.spin + turn / fullTurn,
  };
}

function slowDown(speed: number, friction: number): number {
  const change = friction / stepsPerSecond;
  return Math.abs(speed) <= change ? 0 : speed - Math.sign(speed) * change;
}

/** Both teams line up in their own halves, and look at each other. */
export function createBarrelHockeyPawns(details: BarrelHockeyDetails): Pawn[] {
  const { figureCount } = details;
  const rink = new Rink(details);
  const size = figureCount / 2;
  return Array.from({ length: figureCount }, (_, position) => {
    const side = rink.teamOf(position) === 0 ? -1 : 1;
    const row = (position % size) - (size - 1) / 2;
    const pawn = createPawn(side * (3 + 0.6 * Math.abs(row)), row * 1.9);
    const barrel = position === 0 ? rink.drop(0, 0) : undefined;
    return {
      ...pawn,
      facingX: -side,
      facingZ: 0,
      ride: packRide(barrel, idle),
    };
  });
}

export function createBarrelHockeyRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { rink: Rink } {
  const rink = new Rink({
    figureCount,
    drops: Array.from({ length: knownDrops }, () => drawTurns(random)),
    goals: [],
  });
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const teams = ([0, 1] as const).map((team) =>
    everybody.filter((position) => rink.teamOf(position) === team),
  ) as [number[], number[]];
  let isOver = false;

  function countGoal(pawns: readonly Pawn[], step: number): void {
    const barrel = readBarrel(pawns);
    const team = rink.findGoal(barrel);
    const { goals } = rink.details;
    // Every barrel only counts once.
    if (team === undefined || goals.length > barrel.number) return;
    const worth = step > doubleStep ? 2 : 1;
    const goal: Goal = { step, team, by: barrel.touchedBy, worth };
    rink.details = { ...rink.details, goals: [...goals, goal] };
  }

  return {
    rink,
    pawns: createBarrelHockeyPawns(rink.details),
    get details(): BarrelHockeyDetails {
      return rink.details;
    },
    get isOver() {
      return isOver;
    },
    step(pawns, inputs, step) {
      const moved = rink.move(pawns, inputs, step);
      if (isOver) return moved;
      countGoal(moved, step);
      const [left, right] = [rink.countGoals(0), rink.countGoals(1)];
      const isDecided = Math.max(left, right) >= barrelHockey.goalsToWin;
      const isTimeUp = step >= lastStep && left !== right;
      isOver = isDecided || isTimeUp || step >= overtimeStep;
      return moved;
    },
    rank() {
      const [left, right] = [rink.countGoals(0), rink.countGoals(1)];
      if (left === right) return [everybody];
      return left > right ? [teams[0], teams[1]] : [teams[1], teams[0]];
    },
  };
}

/** Lengthwise, crosswise or anything in between. */
function drawTurns(random: Random): number {
  return round(random() / 2);
}
