// Bratfett: everybody slides around in a giant pan that somebody tilts. Again and
// again it heats up until it glows, except for a few cool spots, and there is not
// room for everybody. Whoever stands somewhere else jumps up screaming and gets
// darker. After the third time they are done. The last one in the pan wins.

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
import { createRandom, drawInteger, type Random } from "../random.ts";
import { findDistance, keepInCircle, middle, type Place } from "./circle.ts";
import { findGrowth } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters. */
export const fryingPan = {
  /** After so many, whoever was not careful enough is well done. */
  mostBlisters: 3,
  /** Usually it is over long before the last one. */
  waveCount: 11,
  /** Before the first cool spots show up, everybody may look around. */
  firstStep: 1 * stepsPerSecond,
  /** So long before it glows, the cool spots can be seen, at first and at last. */
  firstWarningSteps: 2.8 * stepsPerSecond,
  lastWarningSteps: 1.6 * stepsPerSecond,
  /** Longer than a jump. */
  glowSteps: 1 * stepsPerSecond,
  /** Then it cools down for a moment. */
  restSteps: 0.6 * stepsPerSecond,
  /** Nobody can stay where they are, and nobody has to cross the whole pan. */
  shortestWay: 2.3,
  longestWay: 6,
  /** How high somebody jumps with burning feet, in meters per second. */
  screamSpeed: 7,
  /** And how high while it still glows. */
  hopSpeed: 4,
  /** Whoever shoves somebody slides back themselves, and gives up their place. */
  recoilSpeed: 8,
  recoilSteps: 11,
  /** How fast everybody slides where the pan tilts to, at first and at last. */
  firstSlide: 0.45,
  lastSlide: 1.15,
  /** So many steps, it takes to tilt to another side. */
  tiltSteps: 0.8 * stepsPerSecond,
} as const;

/**
 * How large a cool spot is for one, two or three figures. Whoever has their
 * middle in there is safe.
 */
const spotRadii: Readonly<Record<number, number>> = { 1: 0.5, 2: 0.7, 3: 0.86 };

export interface Spot extends Place {
  readonly radius: number;
  /** So many fit in if they do not mind each other. */
  readonly room: number;
}

/** One time in which the pan heats up, glows and cools down again. */
export interface Wave {
  readonly number: number;
  /** The cool spots show up in this step, */
  readonly from: number;
  /** then everything else begins to glow, */
  readonly glowsAt: number;
  /** and stops in this step. */
  readonly coolsAt: number;
}

/** What pages have to know. Whoever has how many blisters is in the pawns. */
export interface FryingPanDetails {
  readonly figureCount: number;
  /** Of every wave up to now. New ones only appear once they can be seen. */
  readonly spots: readonly (readonly Spot[])[];
  /** Where the pan tilts to in every wave up to now, with a length of 1. */
  readonly tilts: readonly Place[];
  readonly isOver?: true;
}

export const waves: readonly Wave[] = planWaves();

function planWaves(): Wave[] {
  const { waveCount, firstWarningSteps, lastWarningSteps } = fryingPan;
  let from: number = fryingPan.firstStep;
  return Array.from({ length: waveCount }, (_, number) => {
    const share = number / (waveCount - 1);
    const warning =
      firstWarningSteps + (lastWarningSteps - firstWarningSteps) * share;
    const glowsAt = from + Math.round(warning);
    const coolsAt = glowsAt + fryingPan.glowSteps;
    const wave = { number, from, glowsAt, coolsAt };
    from = coolsAt + fryingPan.restSteps;
    return wave;
  });
}

export const lastStep = waves.at(-1)?.coolsAt ?? 0;

/** The wave whose spots can be seen, and until then the one before. */
export function findWave(step: number): Wave | undefined {
  return waves.findLast(({ from }) => step >= from);
}

export function isGlowing(step: number): boolean {
  const wave = findWave(step);
  return wave !== undefined && step >= wave.glowsAt && step < wave.coolsAt;
}

export function findPanRadius(figureCount: number): number {
  return round(4.8 * findGrowth(figureCount).radius);
}

/**
 * For how many the spots of a wave have room: at first for everybody who is left,
 * then for fewer. The more are left, the more are too many, so that nobody who is
 * out has to wait for long.
 */
export function findRooms(left: number, waveNumber: number): number[] {
  const surplus = left > 4 || (left > 3 && waveNumber > 3) ? 2 : 1;
  const total = Math.max(1, left - (waveNumber === 0 ? 0 : surplus));
  if (total <= 2) return [total];
  if (total === 3) return waveNumber % 2 ? [3] : [2, 1];
  if (total === 4) return waveNumber % 2 ? [3, 1] : [2, 2];
  return total === 5 ? [3, 2] : [2, 2, 2];
}

/** The pan, as far as anybody knows what happens to it. */
export class Pan {
  /** Whatever the server says from now on, this is what counts. */
  details: FryingPanDetails;
  readonly radius: number;
  readonly #arena: Arena;

  constructor(details: FryingPanDetails) {
    this.details = details;
    this.radius = findPanRadius(details.figureCount);
    const size = this.radius + 1;
    this.#arena = { halfWidth: size, halfDepth: size, edge: "WALL" };
  }

  /** The cool spots everybody is after at the moment. */
  spotsAt(step: number): readonly Spot[] {
    const wave = findWave(step);
    if (!wave || step >= wave.coolsAt) return [];
    return this.details.spots[wave.number] ?? [];
  }

  /** Where the pan tilts to, and how much of a slide that is per second. */
  slideAt(step: number): Place {
    const wave = findWave(step);
    if (!wave || this.details.isOver) return middle;
    const goal = this.details.tilts[wave.number] ?? middle;
    const before = this.details.tilts[wave.number - 1] ?? middle;
    const share = Math.min(1, (step - wave.from) / fryingPan.tiltSteps);
    const { firstSlide, lastSlide } = fryingPan;
    const progress = wave.number / (fryingPan.waveCount - 1);
    const pace = firstSlide + (lastSlide - firstSlide) * progress;
    return {
      x: (before.x + (goal.x - before.x) * share) * pace,
      z: (before.z + (goal.z - before.z) * share) * pace,
    };
  }

  readonly move: MovePawns = (pawns, inputs, step) => {
    const slide = this.slideAt(step);
    // Whoever is in the air does not care about the pan.
    const slid = pawns.map((pawn) =>
      pawn.y === 0
        ? {
            ...pawn,
            x: round(pawn.x + slide.x / stepsPerSecond),
            z: round(pawn.z + slide.z / stepsPerSecond),
          }
        : pawn,
    );
    const moved = movePawns(slid, inputs, this.#arena).map((pawn, position) =>
      this.#keep(pawn, pawns[position] as Pawn),
    );
    const { glowsAt } = findWave(step) ?? { glowsAt: 0 };
    if (!isGlowing(step) || this.details.isOver) return moved;
    const spots = this.spotsAt(step);
    const isBurnt = (pawn: Pawn) => pawn.y === 0 && !isCool(pawn, spots);
    // If all of the last ones would go at the same time, nobody would have won.
    const isLast = moved.every(
      (pawn) => hasFallen(pawn) || (isBurnt(pawn) && isBlack(pawn)),
    );
    return moved.map((pawn) => {
      if (!isBurnt(pawn)) return pawn;
      const { burntAt = -1 } = pawn;
      // Once per wave is enough. After that, they only hop.
      if (burntAt >= glowsAt) return { ...pawn, velocityY: fryingPan.hopSpeed };
      return burn(pawn, step, isLast);
    });
  };

  /** Moving forgets whatever only matters in the pan. */
  #keep(moved: Pawn, before: Pawn): Pawn {
    const { blisters = 0, burntAt } = before;
    const pawn = slideBack(moved, before);
    return {
      ...keepInCircle(pawn, this.radius - bodyRadius),
      blisters,
      ...(burntAt !== undefined && { burntAt }),
    };
  }
}

export function isCool(place: Place, spots: readonly Spot[]): boolean {
  return spots.some((spot) => findDistance(spot, place) <= spot.radius);
}

/** In hot fat, whoever pushes somebody away slides just as well. */
function slideBack(pawn: Pawn, before: Pawn): Pawn {
  const hasHit =
    pawn.stopSteps !== undefined &&
    before.stopSteps === undefined &&
    pawn.shovedBy === undefined;
  if (!hasHit) return pawn;
  const { recoilSpeed, recoilSteps } = fryingPan;
  return {
    ...pawn,
    velocityX: round(-pawn.facingX * recoilSpeed),
    velocityZ: round(-pawn.facingZ * recoilSpeed),
    staggerSteps: recoilSteps,
  };
}

/** Once more, and they are out. */
function isBlack({ blisters = 0 }: Pawn): boolean {
  return blisters >= fryingPan.mostBlisters - 1;
}

/** @param isSpared Whether it only hurts, but does not count. */
function burn(pawn: Pawn, step: number, isSpared: boolean): Pawn {
  const { blisters: before = 0 } = pawn;
  const blisters = isSpared ? before : before + 1;
  const { mostBlisters, screamSpeed } = fryingPan;
  const burnt = { ...pawn, blisters, burntAt: step };
  if (blisters < mostBlisters) return { ...burnt, velocityY: screamSpeed };
  // Below the floor, nobody is in anybody's way.
  return { ...burnt, y: -0.01, velocityX: 0, velocityY: 0, velocityZ: 0 };
}

/** In a circle around the middle, everybody looking at each other. */
export function createFryingPanPawns(figureCount: number): Pawn[] {
  const reach = findPanRadius(figureCount) * 0.55;
  return Array.from({ length: figureCount }, (_, position) => {
    const angle = (2 * Math.PI * (position + 0.5)) / figureCount;
    const [x, z] = [-Math.sin(angle), Math.cos(angle)];
    return {
      ...createPawn(x * reach, z * reach),
      facingX: round(-x),
      facingZ: round(-z),
      blisters: 0,
    };
  });
}

/** Not too close to the last ones, and not too far away for anybody. */
function drawSpots(
  random: Random,
  radius: number,
  rooms: readonly number[],
  before: readonly Spot[],
): Spot[] {
  const { shortestWay, longestWay } = fryingPan;
  const spots: Spot[] = [];
  for (const room of rooms) {
    const own = spotRadii[room] ?? 0.5;
    const most = radius - bodyRadius - own - 0.1;
    const isFair = (place: Place, tolerance: number) =>
      findDistance(place, middle) <= most &&
      before.every((spot) => {
        const way = findDistance(spot, place);
        return way >= shortestWay - tolerance && way <= longestWay;
      }) &&
      spots.every(
        (spot) =>
          findDistance(spot, place) >= spot.radius + own + 1.4 - tolerance,
      );
    for (let attempt = 0; ; attempt++) {
      const place = {
        x: round((2 * random() - 1) * most),
        z: round((2 * random() - 1) * most),
      };
      // Better a bit too close than looking for a place forever.
      if (!isFair(place, attempt / 60)) continue;
      spots.push({ ...place, radius: own, room });
      break;
    }
  }
  return spots;
}

export function createFryingPanRules({
  figureCount,
  random: shared,
}: MinigameStart): MinigameRules & {
  readonly pan: Pan;
  readonly details: FryingPanDetails;
} {
  const random = createRandom(drawInteger(shared, 0, 2 ** 31 - 1));
  const pan = new Pan({ figureCount, spots: [], tilts: [] });
  const waiting = createFryingPanPawns(figureCount);
  let latest: readonly Pawn[] = waiting;
  const isIn = (position: number) => !hasFallen(latest[position] as Pawn);

  function heatUp({ number }: Wave): void {
    const { spots, tilts } = pan.details;
    const left = latest.filter((pawn) => !hasFallen(pawn)).length;
    const rooms = findRooms(left, number);
    const next = drawSpots(random, pan.radius, rooms, spots.at(-1) ?? []);
    const angle = 2 * Math.PI * random();
    const tilt = { x: round(Math.sin(angle)), z: round(Math.cos(angle)) };
    pan.details = {
      ...pan.details,
      spots: [...spots, next],
      tilts: [...tilts, tilt],
    };
  }

  return {
    pan,
    pawns: waiting,
    get details() {
      return pan.details;
    },
    step(pawns, inputs, step) {
      const wave = findWave(step);
      const isNew = wave && pan.details.spots.length <= wave.number;
      if (isNew && !pan.details.isOver) heatUp(wave);
      latest = pan.move(pawns, inputs, step);
      const left = [...latest.keys()].filter(isIn).length;
      if (left <= 1 || step >= lastStep) {
        pan.details = { ...pan.details, isOver: true };
      }
      return [...latest];
    },
    get isOver() {
      return pan.details.isOver === true;
    },
    /** Whoever is still in, those with the best skin first, then the others. */
    rank() {
      const rate = (position: number) => {
        const { blisters = 0, burntAt = 0 } = latest[position] as Pawn;
        return isIn(position) ? lastStep + 9 - blisters : burntAt;
      };
      const positions = [...latest.keys()];
      return [...new Set(positions.map(rate))]
        .toSorted((one, other) => other - one)
        .map((rating) =>
          positions.filter((position) => rate(position) === rating),
        );
    },
  };
}
