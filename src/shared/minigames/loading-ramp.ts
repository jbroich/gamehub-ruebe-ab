// Rampensau: a loading ramp made of loose platforms. Trucks back up to it, take
// a platform and drive off with it, together with whoever is too slow. Whoever
// falls comes back through one of the gates. Whoever has fallen the fewest times
// stands in the spotlight, and whoever stands there in the end wins.

import {
  bodyRadius,
  createPawn,
  hasFallen,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawFrom, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { ShoveWatch } from "./shove-watch.ts";

/** Every number of the rules. Lengths are in meters. */
export const loadingRamp = {
  lastStep: 38 * stepsPerSecond,
  /**
   * Of a platform, from its left to its right. Everybody can jump that far, even
   * if they take off a moment too early.
   */
  bayWidth: 2.2,
  /** Of a platform, from the wall to its front edge. */
  bayDepth: 5.2,
  /** The first platform leaves in this step, */
  firstLeaveStep: 5 * stepsPerSecond,
  /** and the pause until the next one gets shorter and shorter. */
  firstPause: 3.4 * stepsPerSecond,
  lastPause: 2.2 * stepsPerSecond,
  /** So long before it leaves, everybody sees the truck back up. */
  announcedSteps: 2.4 * stepsPerSecond,
  /** Once too few are left, a truck brings one back first. */
  exchangeSteps: 1.3 * stepsPerSecond,
  /** How a truck speeds up, in meters per second squared. */
  truckAcceleration: 8,
  /** Whoever stands on a truck that sets off loses balance for so long. */
  jerkSteps: 18,
  /** Further out than this, nobody gets back from a truck. */
  farthestRide: 5.6,
  /** Whoever falls within this time after a shove was shoved off. */
  creditSeconds: 2.5,
  /** So much of their speed, whoever slides on a platform keeps in every step. */
  grip: 0.9,
  /** How whoever has shoved somebody stumbles on. */
  lungeSpeed: 11,
  lungeSteps: 14,
  /** How fast whoever returns stumbles out of the gate. */
  returnSpeed: 4,
} as const;

const { bayWidth, bayDepth } = loadingRamp;
/** The wall is at the back, the edge in front. */
export const backZ = -bayDepth / 2;
export const frontZ = bayDepth / 2;
/** Nobody jumps over the wall. */
const wallHeight = 9;
/** A pawn that has fallen this deep was out of sight for a while. */
const lowestHeight = -20;

/** Something a truck does. */
export interface Haul {
  readonly kind: "LEAVE" | "ARRIVE";
  /** Counted from the left. */
  readonly bay: number;
  /** In this step the platform starts to leave, or it has arrived. */
  readonly step: number;
}

/** Somebody who fell off or was driven away. */
export interface Loss {
  readonly step: number;
  readonly position: number;
  /** Who shoved them, if anybody did. */
  readonly by?: number;
  /** Whether a truck took them along. */
  readonly isTaken?: true;
}

/** What pages have to know. */
export interface LoadingRampDetails {
  readonly figureCount: number;
  /**
   * What the trucks do, in this order. A new one is only added once it can be
   * seen, so nobody learns from a message where it is safe to stand.
   */
  readonly hauls: readonly Haul[];
  /** How often everybody has fallen, by the position of the pawns. */
  readonly falls: readonly number[];
  /** When they fell the last time, or 0. */
  readonly fellAt: readonly number[];
  readonly lastLoss?: Loss;
  readonly isOver?: true;
}

/** With so many platforms, the game begins. */
export function countBays(figureCount: number): number {
  return figureCount < 3 ? 4 : figureCount < 5 ? 5 : figureCount + 1;
}

/** Fewer than this never stay. */
export function countLastBays(figureCount: number): number {
  return Math.max(2, figureCount - 2);
}

/** A platform as it is during a step. */
export interface Platform {
  readonly bay: number;
  readonly x: number;
  /** How far it is in front of its place. */
  readonly z: number;
}

/** The ramp, as far as it is known. */
export class Ramp {
  /** Whatever the server says from now on, this is what counts. */
  details: LoadingRampDetails;
  readonly bayCount: number;

  constructor(details: LoadingRampDetails) {
    this.details = details;
    this.bayCount = countBays(details.figureCount);
  }

  get halfWidth(): number {
    return (this.bayCount * bayWidth) / 2;
  }

  /** Where the middle of a bay is. */
  findBayX(bay: number): number {
    return round((bay + 0.5) * bayWidth - this.halfWidth);
  }

  findBay(x: number): number {
    return Math.floor((x + this.halfWidth) / bayWidth);
  }

  /** How far a platform is in front of its place. Nothing if it is not there. */
  offsetAt(bay: number, step: number): number | undefined {
    let offset: number | undefined = 0;
    for (const haul of this.details.hauls) {
      if (haul.bay !== bay) continue;
      if (haul.kind === "LEAVE") {
        if (step > haul.step) offset = findWay(step - haul.step);
      } else {
        const isComing = step > haul.step - loadingRamp.announcedSteps;
        // Trucks back up as they leave, only the other way around.
        if (isComing) offset = findWay(Math.max(0, haul.step - step));
      }
    }
    return offset !== undefined && offset < goneAt ? offset : undefined;
  }

  platformsAt(step: number): Platform[] {
    return Array.from({ length: this.bayCount }, (_, bay) => bay).flatMap(
      (bay) => {
        const z = this.offsetAt(bay, step);
        return z === undefined ? [] : [{ bay, x: this.findBayX(bay), z }];
      },
    );
  }

  /** From 0 to 1, how close a platform is to being taken away. */
  findUrgency(bay: number, step: number): number {
    const { announcedSteps } = loadingRamp;
    const haul = this.details.hauls.find(
      (one) => one.kind === "LEAVE" && one.bay === bay && one.step >= step,
    );
    return haul ? Math.max(0, 1 - (haul.step - step) / announcedSteps) : 0;
  }

  /** Those that stay for now, for whoever looks for a safe place. */
  safeBaysAt(step: number): number[] {
    const { hauls } = this.details;
    return this.platformsAt(step)
      .filter(({ bay, z }) => {
        const isLeaving = hauls.some(
          (haul) =>
            haul.kind === "LEAVE" && haul.bay === bay && haul.step >= step,
        );
        return z === 0 && !isLeaving;
      })
      .map(({ bay }) => bay);
  }

  /**
   * Everybody, whoever is ahead first. Among those who have fallen equally often,
   * it is the one who has been standing up there for the longest time. So the
   * spotlight only ever shows one of them, and seldom two share a place.
   */
  rank(): number[][] {
    const { falls, fellAt } = this.details;
    const rate = (at: number) =>
      (falls[at] ?? 0) * 2 * loadingRamp.lastStep + (fellAt[at] ?? 0);
    const everybody = [...falls.keys()];
    return [...new Set(everybody.map(rate))]
      .toSorted((one, other) => one - other)
      .map((rating) => everybody.filter((at) => rate(at) === rating));
  }

  /** Whoever stands in the spotlight. Nobody as long as two are ahead. */
  get leader(): number | undefined {
    const [ahead = []] = this.rank();
    return ahead.length === 1 ? ahead[0] : undefined;
  }

  readonly move: MovePawns = (pawns, inputs, step) => {
    const before = this.platformsAt(step - 1);
    const platforms = this.platformsAt(step);
    const carried = pawns.map((pawn, position) =>
      pawn.y <= lowestHeight
        ? this.#return(position, pawns, step)
        : ride(pawn, before, platforms),
    );
    return movePawns(carried, inputs, arena).map((moved, position) => {
      const pawn = lunge(moved, pawns[position] as Pawn);
      if (pawn.y !== 0) return pawn;
      const platform = findPlatform(pawn, platforms);
      if (!platform) return dropOff(pawn);
      const isTaken = platform.z > loadingRamp.farthestRide;
      // From here on, the picture shows them on the truck.
      return isTaken ? { ...dropOff(pawn), velocityX: 0, velocityZ: 0 } : pawn;
    });
  };

  /** Stumbles out of the gate that is furthest away from all others. */
  #return(position: number, pawns: readonly Pawn[], step: number): Pawn {
    const others = pawns.filter(
      (pawn, index) => index !== position && !hasFallen(pawn),
    );
    const distanceOf = (bay: number) =>
      Math.min(
        ...others.map(({ x }) => Math.abs(x - this.findBayX(bay))),
        this.halfWidth * 2,
      );
    const [first = 0, ...rest] = this.safeBaysAt(step);
    const bay = rest.reduce(
      (best, next) => (distanceOf(next) > distanceOf(best) ? next : best),
      first,
    );
    const pawn = createPawn(this.findBayX(bay), backZ + bodyRadius);
    return { ...pawn, velocityZ: loadingRamp.returnSpeed };
  }
}

/** Everything below is decided by the platforms, so the plane has no end. */
const arena: Arena = {
  halfWidth: 100,
  halfDepth: 100,
  edge: "DROP",
  obstacles: [
    {
      x: 0,
      z: backZ - 1,
      halfWidth: 100,
      halfDepth: 1,
      height: wallHeight,
    },
  ],
};

/** How far a truck gets, or how far away it still is. */
function findWay(steps: number): number {
  const seconds = steps / stepsPerSecond;
  return round((loadingRamp.truckAcceleration * seconds * seconds) / 2);
}

/** Nobody falls as long as so much of them is above a platform. */
const footRadius = 0.15;
/** Further away than this, a platform is out of the picture. */
const goneAt = 14;

/** The platform below somebody, whether they stand on it or not. */
export function findPlatform(
  { x, z }: Pick<Pawn, "x" | "z">,
  platforms: readonly Platform[],
): Platform | undefined {
  const isBelow = (platform: Platform, tiptoe: number) =>
    Math.abs(x - platform.x) <= bayWidth / 2 + tiptoe &&
    Math.abs(z - platform.z) <= bayDepth / 2 + tiptoe;
  return (
    platforms.find((platform) => isBelow(platform, 0)) ??
    platforms.find((platform) => isBelow(platform, footRadius))
  );
}

/** Platforms take along whoever stands on them. */
function ride(
  pawn: Pawn,
  before: readonly Platform[],
  platforms: readonly Platform[],
): Pawn {
  if (pawn.y !== 0) return pawn;
  const from = findPlatform(pawn, before);
  const to = platforms.find(({ bay }) => bay === from?.bay);
  if (!from || !to) return pawn;
  const isSettingOff = from.z === 0 && to.z > 0;
  const staggerSteps = isSettingOff ? loadingRamp.jerkSteps : pawn.staggerSteps;
  // The treads are good for something: nobody slides across half of the ramp.
  const isSliding = pawn.staggerSteps > 0 && !pawn.stopSteps;
  const grip = isSliding ? loadingRamp.grip : 1;
  return {
    ...pawn,
    staggerSteps,
    z: round(pawn.z + to.z - from.z),
    velocityX: round(pawn.velocityX * grip),
    velocityZ: round(pawn.velocityZ * grip),
  };
}

/** Whoever shoves somebody stumbles after them, so nobody does it at an edge. */
function lunge(pawn: Pawn, before: Pawn): Pawn {
  const hasHit =
    pawn.stopSteps !== undefined &&
    before.stopSteps === undefined &&
    pawn.shovedBy === undefined;
  if (!hasHit || pawn.y !== 0) return pawn;
  const { lungeSpeed, lungeSteps } = loadingRamp;
  return {
    ...pawn,
    velocityX: round(pawn.facingX * lungeSpeed),
    velocityZ: round(pawn.facingZ * lungeSpeed),
    staggerSteps: lungeSteps,
  };
}

/** Begins to fall exactly as everywhere else. */
function dropOff(pawn: Pawn): Pawn {
  return { ...pawn, y: -0.033, velocityY: -1 };
}

/** Next to each other in the middle of the ramp, looking to the front. */
export function createLoadingRampPawns(figureCount: number): Pawn[] {
  const width = countBays(figureCount) * bayWidth;
  return Array.from({ length: figureCount }, (_, position) =>
    createPawn(((position + 0.5) / figureCount - 0.5) * width, 0),
  );
}

/** When which platform leaves or comes back, for a whole game. */
export function planHauls(random: Random, figureCount: number): Haul[] {
  const { firstLeaveStep, firstPause, lastPause, exchangeSteps, lastStep } =
    loadingRamp;
  const hauls: Haul[] = [];
  let there = Array.from({ length: countBays(figureCount) }, (_, bay) => bay);
  const all = [...there];
  let step: number = firstLeaveStep;
  // Whatever begins later is not over before the game.
  while (step < lastStep - 2 * stepsPerSecond) {
    let latest: number | undefined;
    if (there.length <= countLastBays(figureCount)) {
      const kept = there;
      latest = drawFrom(
        random,
        all.filter(
          (bay) =>
            !kept.includes(bay) && kept.some((at) => Math.abs(at - bay) <= 1),
        ),
      );
      hauls.push({ kind: "ARRIVE", bay: latest, step: Math.round(step) });
      there = [...there, latest].toSorted((one, other) => one - other);
      step += exchangeSteps;
    }
    const [now, newest] = [there, latest];
    const bay = drawFrom(
      random,
      now.filter(
        (one) => one !== newest && isWalkable(now.filter((at) => at !== one)),
      ),
    );
    hauls.push({ kind: "LEAVE", bay, step: Math.round(step) });
    there = there.filter((one) => one !== bay);
    const share = Math.min(1, step / lastStep);
    step += firstPause + (lastPause - firstPause) * share;
  }
  return hauls;
}

/** Whether nobody has to jump over more than one missing platform. */
function isWalkable(bays: readonly number[]): boolean {
  return bays.every(
    (bay, index) => index === 0 || bay - (bays[index - 1] ?? 0) <= 2,
  );
}

export function createLoadingRampRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & {
  readonly ramp: Ramp;
  readonly details: LoadingRampDetails;
} {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const ramp = new Ramp({
    figureCount,
    hauls: [],
    falls: everybody.map(() => 0),
    fellAt: everybody.map(() => 0),
  });
  const plan = planHauls(random, figureCount);
  const shoves = new ShoveWatch(loadingRamp.creditSeconds);

  function announce(step: number): void {
    const { hauls } = ramp.details;
    const news = plan
      .slice(hauls.length)
      .filter((haul) => haul.step - loadingRamp.announcedSteps <= step);
    if (news.length === 0) return;
    ramp.details = { ...ramp.details, hauls: [...hauls, ...news] };
  }

  function countLoss(position: number, pawn: Pawn, step: number): void {
    const isTaken = findPlatform(pawn, ramp.platformsAt(step)) !== undefined;
    const by = shoves.takeCulprit(position, step);
    const falls = ramp.details.falls.map((count, at) =>
      at === position ? count + 1 : count,
    );
    ramp.details = {
      ...ramp.details,
      falls,
      fellAt: ramp.details.fellAt.map((last, at) =>
        at === position ? step : last,
      ),
      lastLoss: {
        step,
        position,
        ...(by !== undefined && { by }),
        ...(isTaken && { isTaken }),
      },
    };
  }

  return {
    ramp,
    pawns: createLoadingRampPawns(figureCount),
    get details() {
      return ramp.details;
    },
    step(pawns, inputs, step) {
      const isRunning = !ramp.details.isOver;
      if (isRunning) announce(step);
      const moved = ramp.move(pawns, inputs, step);
      if (!isRunning) return moved;
      shoves.watch(pawns, moved, step);
      for (const position of everybody) {
        const pawn = moved[position] as Pawn;
        if (hasFallen(pawn) && !hasFallen(pawns[position] as Pawn)) {
          countLoss(position, pawn, step);
        }
      }
      if (step >= loadingRamp.lastStep) {
        ramp.details = { ...ramp.details, isOver: true };
      }
      return moved;
    },
    get isOver() {
      return ramp.details.isOver === true;
    },
    rank: () => ramp.rank(),
  };
}
