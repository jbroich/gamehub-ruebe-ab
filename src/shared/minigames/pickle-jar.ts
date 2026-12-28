// Gurkenglas: everybody is inside of a giant jar. The vinegar rises, slices of
// pickle float on it, and none of them carries anybody for long. Nobody is ever
// out: whoever lies in the vinegar paddles slowly to the next slice and gets
// sourer with every moment. The least sour one wins.

import {
  bodyRadius,
  createPawn,
  idle,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawInteger, type Random } from "../random.ts";
import { findDistance, keepInCircle, middle, type Place } from "./circle.ts";
import { findGrowth } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { stumble } from "./stumble.ts";

/** Every number of the rules. Lengths are in meters. */
export const pickleJar = {
  /** Until the jar is full to the brim. */
  lastStep: 36 * stepsPerSecond,
  /** So many slices more than figures swim around in the beginning. */
  spareSlices: 2,
  /** How far a slice reaches from its middle. The smallest one has room for two. */
  smallestSlice: 1.05,
  largestSlice: 1.3,
  /** The top of a slice above the vinegar, as long as it is dry. */
  sliceHeight: 0.42,
  /** From the first slice that falls apart to the last one. */
  firstLossStep: 9 * stepsPerSecond,
  lastLossStep: 27 * stepsPerSecond,
  /** So long before it falls apart, a slice turns soft and everybody sees it. */
  softSteps: 2.5 * stepsPerSecond,
  /** How long a dry slice carries a single figure, at first and in the end. */
  firstCarrySteps: 5.5 * stepsPerSecond,
  lastCarrySteps: 3.2 * stepsPerSecond,
  /** So much a slice gets soaked at once when somebody lands on it. */
  landingSoak: 0.22,
  /** How long a soaked slice needs to get dry again, if nobody is on it. */
  dryingSteps: 5 * stepsPerSecond,
  /** How long a slice stays below the surface after it went down. */
  divingSteps: 2.5 * stepsPerSecond,
  /** How long it takes to come up. */
  risingSteps: 12,
  /** Paddling is slower than walking by this factor. */
  paddling: 0.5,
  /** How fast somebody at the edge slides off a slice that tilts. */
  slideSpeed: 1.2,
  /** How whoever has shoved somebody stumbles after them. */
  lungeSpeed: 8,
  lungeSteps: 10,
  /** How sour a second in the vinegar makes, in percent. It gets stronger. */
  firstSourness: 2,
  lastSourness: 6,
} as const;

/** How sour, in percent, whoever lies in the vinegar gets during this step. */
export function findSourness(step: number): number {
  const { firstSourness, lastSourness, lastStep } = pickleJar;
  const share = Math.min(1, step / lastStep);
  const perSecond = firstSourness + (lastSourness - firstSourness) * share;
  return perSecond / stepsPerSecond;
}

/** From its middle to the glass. */
export function findJarRadius(figureCount: number): number {
  const { radius } = findGrowth(figureCount);
  return round((3.7 + 0.42 * Math.min(4, figureCount)) * radius);
}

/** How much vinegar is in the jar, from 0 to 1. */
export function findLevel(step: number): number {
  return Math.min(1, Math.max(0, step / pickleJar.lastStep));
}

/** What changed about a slice the last time, as only the server knows it. */
export interface SliceLoad {
  /** In this step, */
  readonly step: number;
  /** it was as soaked as this. At 1, it goes down. */
  readonly soak: number;
  /** So many have been standing on it since then. */
  readonly riders: number;
  /** Until this step, it stays below the surface. */
  readonly sunkUntil?: number;
}

export interface Seat {
  readonly position: number;
  readonly slice: number;
}

/** What pages have to know. Where the slices drift follows from the seed. */
export interface PickleJarDetails {
  readonly seed: number;
  readonly figureCount: number;
  /** In the order of the slices. */
  readonly loads: readonly SliceLoad[];
  /** Once the jar is full. */
  readonly end?: {
    readonly step: number;
    /** Which slice carries whom of those who have won. All others go down. */
    readonly seats: readonly Seat[];
  };
}

export interface Slice {
  readonly index: number;
  readonly radius: number;
  readonly x: number;
  readonly z: number;
  /** Of its top above the vinegar. 0 while it is below the surface. */
  readonly height: number;
  /** From 0, dry, to 1, when it goes down. */
  readonly soak: number;
  /** From 0 to 1, while it is about to fall apart. */
  readonly softness: number;
  /** Whether nobody can stand on it at the moment. */
  readonly isUnder: boolean;
  /** Whether it is gone for good. */
  readonly isGone: boolean;
}

/** Where a slice is and where it goes, whoever stands on it. */
interface Drift {
  x: number;
  z: number;
  velocityX: number;
  velocityZ: number;
}

/** So far apart, two slices already touch each other. */
const rindGap = 0.12;
/** What the page guesses about a height may be off by this much. */
const sameHeight = 0.15;
const bumpPasses = 3;
/** So often, every slice wants to go somewhere else. */
const whimSteps = 1.5 * stepsPerSecond;

/** Everything in the jar that follows from the seed, and from what is known. */
export class Jar {
  /** Whatever the server says from now on, this is what counts. */
  details: PickleJarDetails;
  readonly radius: number;
  readonly radii: readonly number[];
  /** After this step, a slice is gone. Infinity for those that stay. */
  readonly lossSteps: readonly number[];
  /** Who begins on which slice, by lot: some have closer neighbors. */
  readonly startSlices: readonly number[];
  readonly #drifts: (readonly Drift[])[];
  readonly #random: Random;
  /** Where every slice wants to go besides turning around the middle. */
  #whims: readonly Place[] = [];

  constructor(details: PickleJarDetails) {
    this.details = details;
    const { seed, figureCount } = details;
    this.radius = findJarRadius(figureCount);
    this.#random = createRandom(seed);
    const count = countSlices(figureCount);
    this.radii = drawRadii(this.#random, count, figureCount);
    this.lossSteps = planLosses(this.#random, count, figureCount);
    this.startSlices = drawOrder(this.#random, figureCount);
    const start = placeSlices(count, figureCount, this.radius);
    // Until there is room for all of them, whatever their size.
    for (let push = 0; push < 20; push++) this.#bump(start, 0);
    this.#drifts = [start.map(roundDrift)];
  }

  driftAt(index: number, step: number): Place {
    while (this.#drifts.length <= step) this.#driftOn();
    const drift = this.#drifts[Math.max(0, step)]?.[index];
    if (!drift) throw new Error(`There is no slice ${index}`);
    return drift;
  }

  /**
   * The vinegar turns, faster and faster, and every slice has a whim of its own.
   * Only uses calculations that are the same in every browser.
   */
  #driftOn(): void {
    const step = this.#drifts.length;
    const before = this.#drifts.at(-1) ?? [];
    if (step % whimSteps === 1) {
      this.#whims = before.map(() => ({
        x: this.#random() * 2 - 1,
        z: this.#random() * 2 - 1,
      }));
    }
    const pace = 0.45 + 0.75 * findLevel(step);
    const turn = (1.3 * pace) / this.radius;
    // The last ones meet in the middle, where everybody can see the crowd.
    const pull = 0.16 * findLevel(step);
    const drifts = before.map((slice, index) => {
      const whim = this.#whims[index] ?? { x: 0, z: 0 };
      const goalX = whim.x * pace * 0.8 - slice.z * turn - slice.x * pull;
      const goalZ = whim.z * pace * 0.8 + slice.x * turn - slice.z * pull;
      const velocityX = slice.velocityX + (goalX - slice.velocityX) * 0.04;
      const velocityZ = slice.velocityZ + (goalZ - slice.velocityZ) * 0.04;
      return {
        x: slice.x + velocityX / stepsPerSecond,
        z: slice.z + velocityZ / stepsPerSecond,
        velocityX,
        velocityZ,
      };
    });
    this.#bump(drifts, step);
    this.#drifts.push(drifts.map(roundDrift));
  }

  /** When two slices meet, or one meets the glass, they bounce off. */
  #bump(drifts: readonly Drift[], step: number): void {
    const floating = [...drifts.entries()]
      .filter(([index]) => !this.#isGone(index, step))
      .map(([index, drift]) => ({ drift, radius: this.radii[index] ?? 0 }));
    // Whoever is pushed away by one may only get into the way of the next.
    for (let pass = 0; pass < bumpPasses; pass++) {
      floating.forEach(({ drift, radius }, index) => {
        for (const other of floating.slice(index + 1)) {
          bounce(drift, other.drift, radius + other.radius + rindGap);
        }
        stayInside(drift, this.radius - radius - rindGap);
      });
    }
  }

  #isGone(index: number, step: number): boolean {
    return step >= (this.lossSteps[index] ?? 0);
  }

  /** How soaked a slice is by now, as long as nothing changes. */
  soakAt(index: number, step: number): number {
    const load = this.details.loads[index];
    if (!load) return 0;
    const { soak, riders, sunkUntil } = load;
    if (sunkUntil !== undefined) return step < sunkUntil ? 1 : 0;
    const steps = Math.max(0, step - load.step);
    const change =
      riders > 0
        ? (steps * riders) / this.findCarrySteps(index, load.step)
        : -steps / pickleJar.dryingSteps;
    return Math.min(1, Math.max(0, soak + change));
  }

  /** How long a dry slice carries one figure from this step on. */
  findCarrySteps(index: number, step: number): number {
    const { firstCarrySteps, lastCarrySteps, smallestSlice } = pickleJar;
    const steps =
      firstCarrySteps + (lastCarrySteps - firstCarrySteps) * findLevel(step);
    return (steps * (this.radii[index] ?? 1)) / smallestSlice;
  }

  sliceAt(index: number, step: number): Slice {
    const whole = Math.floor(step);
    const from = this.driftAt(index, whole);
    const to = step > whole ? this.driftAt(index, whole + 1) : from;
    const { softSteps, sliceHeight, risingSteps } = pickleJar;
    const soak = this.soakAt(index, step);
    const left = (this.lossSteps[index] ?? 0) - step;
    const softness = Math.min(1, Math.max(0, 1 - left / softSteps));
    const isGone = this.#isGone(index, whole);
    const isUnder = isGone || soak >= 1 || this.#isLetDown(index, step);
    // A wet slice lies lower, and one that has just come up is still rising.
    const sunkUntil = this.details.loads[index]?.sunkUntil ?? -Infinity;
    const rise = Math.min(1, (step - sunkUntil + 1) / risingSteps);
    const wear = Math.max(soak, softness);
    return {
      index,
      radius: this.radii[index] ?? 0,
      x: from.x + (to.x - from.x) * (step - whole),
      z: from.z + (to.z - from.z) * (step - whole),
      height: isUnder ? 0 : round(sliceHeight * rise * (1 - 0.8 * wear)),
      soak,
      softness,
      isUnder,
      isGone,
    };
  }

  #isLetDown(index: number, step: number): boolean {
    const { end } = this.details;
    if (!end || step < end.step) return false;
    return !end.seats.some(({ slice }) => slice === index);
  }

  slicesAt(step: number): Slice[] {
    return this.radii.map((_, index) => this.sliceAt(index, step));
  }

  readonly move: MovePawns = (pawns, inputs, step) => {
    const slicesBefore = this.slicesAt(step - 1);
    const slices = this.slicesAt(step);
    const arena: Arena = {
      halfWidth: this.radius,
      halfDepth: this.radius,
      edge: "WALL",
      obstacles: slices
        .filter(({ isUnder }) => !isUnder)
        .flatMap(createObstacles),
    };
    const carried = carry(pawns, slicesBefore, slices);
    const wishes = pawns.map((pawn, position) =>
      paddle(pawn, inputs[position] ?? idle),
    );
    const { end } = this.details;
    const { lungeSpeed, lungeSteps } = pickleJar;
    return movePawns(carried, wishes, arena).map((moved, position) => {
      const before = pawns[position] as Pawn;
      const pawn = stumble(moved, before, lungeSpeed, lungeSteps);
      // Hopping in the vinegar does not help, only a slice does.
      const isWet =
        isLying(pawn) ||
        (pawns[position]?.isWet === true &&
          findRidden(pawn, slices) === undefined);
      const gain = isWet && !end ? findSourness(step) : 0;
      const sourness = round((pawns[position]?.sourness ?? 0) + gain);
      const kept = {
        ...keepInCircle(pawn, this.radius - bodyRadius),
        ...(isWet && { isWet }),
      };
      const row = end?.seats.findIndex((one) => one.position === position);
      const seat = end?.seats[row ?? -1];
      const slice = seat && slices[seat.slice];
      if (!slice) return { ...kept, sourness };
      return { ...takeSeat(kept, slice, row ?? 0), sourness };
    });
  };
}

function countSlices(figureCount: number): number {
  return figureCount + pickleJar.spareSlices;
}

function drawOrder(random: Random, count: number): number[] {
  const left = Array.from({ length: count }, (_, index) => index);
  return Array.from({ length: count }, () => {
    const [drawn = 0] = left.splice(drawInteger(random, 0, left.length - 1), 1);
    return drawn;
  });
}

/** Never enough for everybody. */
export function countLastSlices(figureCount: number): number {
  return Math.floor(figureCount / 2);
}

/** Everybody begins on a slice of the same size. */
function drawRadii(random: Random, count: number, figureCount: number) {
  const { smallestSlice, largestSlice } = pickleJar;
  return Array.from({ length: count }, (_, index) => {
    const share = index < figureCount ? 0.5 : random();
    return round(smallestSlice + share * (largestSlice - smallestSlice));
  });
}

/** One slice after the other falls apart, until too few are left. */
function planLosses(random: Random, count: number, figureCount: number) {
  const steps = Array.from({ length: count }, () => Infinity);
  const lostCount = count - countLastSlices(figureCount);
  const { firstLossStep, lastLossStep } = pickleJar;
  const pause = (lastLossStep - firstLossStep) / Math.max(1, lostCount - 1);
  for (let lost = 0; lost < lostCount; lost++) {
    const left = [...steps.keys()].filter((slice) => steps[slice] === Infinity);
    const drawn = left[drawInteger(random, 0, left.length - 1)] ?? 0;
    steps[drawn] = Math.round(firstLossStep + lost * pause);
  }
  return steps;
}

/** The first ones in a circle, one for each figure, the others in the middle. */
function placeSlices(count: number, figureCount: number, radius: number) {
  return Array.from({ length: count }, (_, index): Drift => {
    const isStart = index < figureCount;
    const spareCount = count - figureCount;
    const share = isStart
      ? (index + 0.5) / figureCount
      : (index - figureCount) / spareCount;
    const reach = isStart ? radius - 1.35 : 1.35;
    const angle = 2 * Math.PI * share;
    return roundDrift({
      x: -Math.sin(angle) * reach,
      z: Math.cos(angle) * reach,
      velocityX: 0,
      velocityZ: 0,
    });
  });
}

/** Rounded, so that every browser goes on from the same numbers. */
function roundDrift({ x, z, velocityX, velocityZ }: Drift): Drift {
  return {
    x: round(x),
    z: round(z),
    velocityX: round(velocityX),
    velocityZ: round(velocityZ),
  };
}

function bounce(one: Drift, other: Drift, reach: number): void {
  const distance = findDistance(one, other);
  const overlap = reach - distance;
  if (overlap <= 0 || distance === 0) return;
  const [x, z] = [(other.x - one.x) / distance, (other.z - one.z) / distance];
  one.x -= (x * overlap) / 2;
  one.z -= (z * overlap) / 2;
  other.x += (x * overlap) / 2;
  other.z += (z * overlap) / 2;
  const approach =
    (one.velocityX - other.velocityX) * x +
    (one.velocityZ - other.velocityZ) * z;
  if (approach <= 0) return;
  one.velocityX -= x * approach;
  one.velocityZ -= z * approach;
  other.velocityX += x * approach;
  other.velocityZ += z * approach;
}

function stayInside(drift: Drift, limit: number): void {
  const reach = findDistance(drift, middle);
  if (reach <= limit) return;
  const [x, z] = [drift.x / reach, drift.z / reach];
  drift.x = x * limit;
  drift.z = z * limit;
  const outward = drift.velocityX * x + drift.velocityZ * z;
  if (outward <= 0) return;
  drift.velocityX -= 1.6 * outward * x;
  drift.velocityZ -= 1.6 * outward * z;
}

/** Whether somebody is in the vinegar and not just above it. */
export function isLying(pawn: Pawn): boolean {
  return pawn.y === 0;
}

/** The slice somebody stands on, if any. */
export function findRidden(
  pawn: Pawn,
  slices: readonly Slice[],
): Slice | undefined {
  if (pawn.y <= 0 || pawn.velocityY !== 0) return undefined;
  return slices.find(
    (slice) =>
      !slice.isUnder &&
      Math.abs(slice.height - pawn.y) < sameHeight &&
      findDistance(slice, pawn) <= slice.radius + 0.3,
  );
}

/**
 * Which way a slice tilts, and how much. Two who stand on opposite sides keep
 * the balance, until one of them jumps.
 */
export function findTilt(slice: Slice, riders: readonly Pawn[]): Place {
  let [x, z] = [0, 0];
  for (const rider of riders) {
    x += (rider.x - slice.x) / slice.radius;
    z += (rider.z - slice.z) / slice.radius;
  }
  const scale = 1 / Math.max(1, findDistance({ x, z }, middle));
  return { x: x * scale, z: z * scale };
}

/** Slices take along whoever stands on them, and drop them where they tilt. */
function carry(
  pawns: readonly Pawn[],
  before: readonly Slice[],
  slices: readonly Slice[],
): Pawn[] {
  const ridden = pawns.map((pawn) => findRidden(pawn, before));
  return pawns.map((pawn, position) => {
    const from = ridden[position];
    const to = from && slices[from.index];
    if (!from || !to) return lift(pawn, slices);
    const riders = pawns.filter((_, other) => ridden[other] === from);
    const tilt = findTilt(from, riders);
    const slide =
      (pickleJar.slideSpeed * (0.35 + 0.65 * from.soak)) / stepsPerSecond;
    return {
      ...pawn,
      x: round(pawn.x + to.x - from.x + tilt.x * slide),
      z: round(pawn.z + to.z - from.z + tilt.z * slide),
      y: to.isUnder ? pawn.y : to.height,
    };
  });
}

/** Whoever has won gets to the middle of a slice, wherever they were. */
function takeSeat(pawn: Pawn, slice: Slice, row: number): Pawn {
  const pullTo = (value: number, goal: number) =>
    round(value + Math.min(0.2, Math.max(-0.2, goal - value)));
  const goal = {
    x: slice.x + (row === 0 ? 0 : (row % 3) * 0.7 - 0.35),
    z: slice.z - 0.4 * row,
  };
  // In a bow, or the rind would be in the way.
  const missing = findDistance(pawn, goal) - 0.3;
  return {
    ...pawn,
    x: pullTo(pawn.x, goal.x),
    z: pullTo(pawn.z, goal.z),
    y: round(slice.height + Math.min(1, Math.max(0, missing))),
    velocityX: 0,
    velocityY: 0,
    velocityZ: 0,
  };
}

/** Whoever paddles where a slice comes up is lucky. */
function lift(pawn: Pawn, slices: readonly Slice[]): Pawn {
  if (!isLying(pawn)) return pawn;
  const slice = slices.find(
    ({ isUnder, height, radius, ...place }) =>
      !isUnder &&
      height < pickleJar.sliceHeight / 8 &&
      findDistance(place, pawn) < radius * 0.8,
  );
  return slice ? { ...pawn, y: slice.height } : pawn;
}

function paddle(pawn: Pawn, input: Input): Input {
  if (!isLying(pawn)) return input;
  // Diagonally, both keys together are longer than one.
  const length = Math.sqrt(input.x * input.x + input.z * input.z);
  const pace = pickleJar.paddling / Math.max(1, length);
  return { ...input, x: input.x * pace, z: input.z * pace };
}

/** Three boxes on top of each other are round enough. */
function createObstacles({ x, z, radius, height }: Slice): Obstacle[] {
  const [long, short, even] = [radius * 0.96, radius * 0.4, radius * 0.72];
  return [
    { x, z, halfWidth: long, halfDepth: short, height },
    { x, z, halfWidth: short, halfDepth: long, height },
    { x, z, halfWidth: even, halfDepth: even, height },
  ];
}

/** Everybody on a slice of their own, looking to the middle. */
export function createPickleJarPawns(jar: Jar): Pawn[] {
  const { figureCount } = jar.details;
  return Array.from({ length: figureCount }, (_, position) => {
    const { x, z, height } = jar.sliceAt(jar.startSlices[position] ?? 0, 0);
    const distance = findDistance({ x, z }, middle);
    return {
      ...createPawn(x, z),
      y: height,
      facingX: round(-x / distance),
      facingZ: round(-z / distance),
      sourness: 0,
    };
  });
}

/** Nothing has touched the slices yet, except for those everybody stands on. */
export function createPickleJarDetails(
  seed: number,
  figureCount: number,
): PickleJarDetails {
  const loads = Array.from(
    { length: countSlices(figureCount) },
    (_, index) => ({ step: 0, soak: 0, riders: index < figureCount ? 1 : 0 }),
  );
  return { seed, figureCount, loads };
}

export function createPickleJarRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & {
  readonly jar: Jar;
  readonly details: PickleJarDetails;
} {
  const seed = drawInteger(random, 0, 2 ** 31 - 1);
  const jar = new Jar(createPickleJarDetails(seed, figureCount));
  const waiting = createPickleJarPawns(jar);
  let latest: readonly Pawn[] = waiting;

  /** Writes down whatever has changed about the slices in this step. */
  function weigh(before: readonly Pawn[], step: number): void {
    const slices = jar.slicesAt(step);
    const ridden = latest.map((pawn) => findRidden(pawn, slices)?.index);
    const known = jar.details.loads;
    /** Whoever comes down on a slice, even if they only jumped on the spot. */
    const landed = ridden.filter(
      (_, position) => (before[position]?.velocityY ?? 0) < 0,
    );
    const loads = known.map((load, index): SliceLoad => {
      const { sunkUntil = -Infinity } = load;
      const soak = slices[index]?.soak ?? 0;
      if (soak >= 1 && step >= sunkUntil) {
        const until = step + pickleJar.divingSteps;
        return { step, soak: 1, riders: 0, sunkUntil: until };
      }
      if (step < sunkUntil + pickleJar.risingSteps) return load;
      const riders = ridden.filter((slice) => slice === index).length;
      const thumps = landed.filter((slice) => slice === index).length;
      if (riders === load.riders && thumps === 0) return load;
      const wetter = soak + thumps * pickleJar.landingSoak;
      return { step, soak: round(Math.min(1, wetter)), riders };
    });
    if (loads.every((load, index) => load === known[index])) return;
    jar.details = { ...jar.details, loads };
  }

  function rank(): number[][] {
    const sournessOf = (position: number) => latest[position]?.sourness ?? 0;
    const positions = [...latest.keys()];
    return [...new Set(positions.map(sournessOf))]
      .toSorted((one, other) => one - other)
      .map((value) =>
        positions.filter((position) => sournessOf(position) === value),
      );
  }

  /** Whoever has won gets a slice, everybody else gets one last bath. */
  function fillUp(step: number): void {
    const slices = jar.slicesAt(step);
    const [winners = []] = rank();
    const seats = winners.flatMap((position): Seat[] => {
      const pawn = latest[position] as Pawn;
      const [closest] = slices
        .filter(({ isGone }) => !isGone)
        .toSorted(
          (one, other) => findDistance(one, pawn) - findDistance(other, pawn),
        );
      const slice = findRidden(pawn, slices) ?? closest;
      return slice ? [{ position, slice: slice.index }] : [];
    });
    // Whoever has won must not go down with their slice just afterwards.
    const loads = jar.details.loads.map((load, index) =>
      seats.some(({ slice }) => slice === index)
        ? { step, soak: 0, riders: 0 }
        : load,
    );
    jar.details = { ...jar.details, loads, end: { step, seats } };
  }

  return {
    jar,
    pawns: waiting,
    get details() {
      return jar.details;
    },
    step(pawns, inputs, step) {
      const isRunning = jar.details.end === undefined;
      latest = jar.move(pawns, inputs, step);
      if (isRunning) weigh(pawns, step);
      if (isRunning && step >= pickleJar.lastStep) fillUp(step);
      return [...latest];
    },
    get isOver() {
      return jar.details.end !== undefined;
    },
    rank,
  };
}
