// Bratfett: everybody slides around in a giant pan that somebody tilts. Again and
// again it heats up until it glows, except for a few cool spots, and there is not
// room for everybody. Whoever stands somewhere else jumps up screaming and gets a
// blister. The fewest blisters win.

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
  type Pawn,
} from "../movement.ts";
import { createRandom, drawInteger, type Random } from "../random.ts";
import { findDistance, keepInCircle, middle, type Place } from "./circle.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters. */
export const fryingPan = {
  waveCount: 10,
  /** From this one on, every blister counts double. */
  firstDouble: 7,
  /** Before the first cool spots show up, everybody may look around. */
  firstStep: 1 * stepsPerSecond,
  /** So long before it glows, the cool spots can be seen, at first and at last. */
  firstWarningSteps: 2.7 * stepsPerSecond,
  lastWarningSteps: 1.7 * stepsPerSecond,
  /** Longer than a jump. */
  glowSteps: 1 * stepsPerSecond,
  /** Then it cools down for a moment. */
  restSteps: 0.7 * stepsPerSecond,
  /** Nobody can stay where they are, and nobody has to cross the whole pan. */
  shortestWay: 2.3,
  longestWay: 6,
  /** How high somebody jumps with burning feet, in meters per second. */
  screamSpeed: 7,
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

/** How many blisters it costs to stand in the wrong place. */
export function findPain(step: number): number {
  return (findWave(step)?.number ?? 0) >= fryingPan.firstDouble ? 2 : 1;
}

export function findPanRadius(figureCount: number): number {
  return round(3.5 + 0.32 * figureCount);
}

/**
 * For how many the spots of a wave have room. In the beginning for everybody, if
 * they spread well. Then for fewer and fewer.
 */
export function findRooms(figureCount: number, waveNumber: number): number[] {
  const missing = waveNumber < 2 ? 0 : waveNumber < 6 ? 1 : 2;
  const total = Math.max(1, figureCount - missing);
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
    const isHot = isGlowing(step) && !this.details.isOver;
    const spots = this.spotsAt(step);
    return movePawnsFairly(slid, inputs, this.#arena, step).map(
      (moved, position) => {
        const { blisters = 0, burntAt } = pawns[position] as Pawn;
        const pawn = {
          ...keepInCircle(moved, this.radius - bodyRadius),
          blisters,
          ...(burntAt !== undefined && { burntAt }),
        };
        const isBurnt = isHot && pawn.y === 0 && !isCool(pawn, spots);
        return isBurnt ? scream(pawn, blisters, step) : pawn;
      },
    );
  };
}

/**
 * Whoever comes first in the list has it a tiny bit easier in a crowd, because
 * bodies are pushed apart one after the other. In here, a crowd is what it is all
 * about, so every second step begins at the other end.
 */
function movePawnsFairly(
  pawns: readonly Pawn[],
  inputs: readonly Input[],
  arena: Arena,
  step: number,
): Pawn[] {
  if (step % 2 === 0) return movePawns(pawns, inputs, arena);
  const backwards = pawns.map((_, position) => inputs[position] ?? idle);
  return movePawns(
    pawns.toReversed(),
    backwards.toReversed(),
    arena,
  ).toReversed();
}

export function isCool(place: Place, spots: readonly Spot[]): boolean {
  return spots.some((spot) => findDistance(spot, place) <= spot.radius);
}

function scream(pawn: Pawn, blisters: number, step: number): Pawn {
  return {
    ...pawn,
    velocityY: fryingPan.screamSpeed,
    blisters: blisters + findPain(step),
    burntAt: step,
  };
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
  figureCount: number,
  waveNumber: number,
  before: readonly Spot[],
): Spot[] {
  const { shortestWay, longestWay } = fryingPan;
  const radius = findPanRadius(figureCount);
  const spots: Spot[] = [];
  for (const room of findRooms(figureCount, waveNumber)) {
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

  function heatUp({ number }: Wave): void {
    const { spots, tilts } = pan.details;
    const next = drawSpots(random, figureCount, number, spots.at(-1) ?? []);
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
      if (step >= lastStep) pan.details = { ...pan.details, isOver: true };
      return [...latest];
    },
    get isOver() {
      return pan.details.isOver === true;
    },
    rank() {
      const countOf = (position: number) => latest[position]?.blisters ?? 0;
      const positions = [...latest.keys()];
      return [...new Set(positions.map(countOf))]
        .toSorted((one, other) => one - other)
        .map((count) =>
          positions.filter((position) => countOf(position) === count),
        );
    },
  };
}
