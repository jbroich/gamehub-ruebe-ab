// What lies around where the rats of Rattenrennen run: one row of rubbish after
// the other, and something to eat in between.

import type { Obstacle } from "../movement.ts";
import { round } from "../movement.ts";
import { createRandom, drawFrom, drawInteger, type Random } from "../random.ts";

export const backyard = {
  /** From the start to the drain. Everybody runs to the east. */
  length: 196,
  /** One fat rat needs that much, or two that squeeze past each other. */
  laneDepth: 1.68,
  firstRow: 15,
  /** Between two rows, everybody has time to look and to change the lane. */
  gap: { least: 8.8, most: 10.6 },
  /** Nothing is that close to the drain, so the last meters are a sprint. */
  freeBeforeEnd: 9,
} as const;

/**
 * Everything that is yellow and low can be jumped over: a `SACK`, or a piece of a
 * `FENCE`. A `BIN` is higher than any rat jumps, so there is only a way around.
 */
export type RubbishKind = "BIN" | "SACK" | "FENCE";

/** Something to run into. Whoever does breaks it, and pays for it with time. */
export interface Rubbish extends Obstacle {
  /** Different from all others, also from the food. */
  readonly id: number;
  readonly kind: RubbishKind;
  readonly lane: number;
}

/** Makes every rat faster, but only the first one that gets there. */
export interface Food {
  readonly id: number;
  readonly lane: number;
  readonly x: number;
  readonly z: number;
}

/** As large as they look. How close is too close is up to the rules. */
const sizes: Record<RubbishKind, Omit<Obstacle, "x" | "z">> = {
  BIN: { halfWidth: 0.55, halfDepth: 0.72, height: 1.55 },
  SACK: { halfWidth: 0.4, halfDepth: 0.7, height: 0.5 },
  /** One next to the other, from one side of the yard to the other. */
  FENCE: { halfWidth: 0.12, halfDepth: backyard.laneDepth / 2, height: 0.5 },
};

/** Six rats need more room than four. */
export function countLanes(figureCount: number): number {
  return figureCount > 4 ? 6 : 5;
}

export function findLaneZ(lane: number, laneCount: number): number {
  return (lane - (laneCount - 1) / 2) * backyard.laneDepth;
}

export function findHalfDepth(laneCount: number): number {
  return (laneCount * backyard.laneDepth) / 2;
}

/** What is in the lanes of a row, from the back to the front. */
type Row = readonly (RubbishKind | undefined)[];

/** Decides row by row what lies around. The same seed leads to the same yard. */
export function fillBackyard(
  seed: number,
  figureCount: number,
): { rubbish: readonly Rubbish[]; food: readonly Food[] } {
  const random = createRandom(seed);
  const laneCount = countLanes(figureCount);
  const lanes = Array.from({ length: laneCount }, (_, lane) => lane);
  const rubbish: Rubbish[] = [];
  const food: Food[] = [];
  const { length, firstRow, gap, freeBeforeEnd } = backyard;
  const placeOf = (x: number, lane: number) => ({
    id: rubbish.length + food.length,
    lane,
    x: round(x),
    z: round(findLaneZ(lane, laneCount)),
  });
  let before: Row = [];
  let sinceFence = 0;
  for (let x = firstRow; x < length - freeBeforeEnd;) {
    const share = x / length;
    const isFence = sinceFence > 1 && random() < 0.45;
    sinceFence = isFence ? 0 : sinceFence + 1;
    const row = isFence
      ? drawFence(random, laneCount, share)
      : drawGaps(random, laneCount, before);
    row.forEach((kind, lane) => {
      if (kind) rubbish.push({ ...placeOf(x, lane), kind, ...sizes[kind] });
    });
    const way = gap.least + random() * (gap.most - gap.least);
    let free: readonly number[] = lanes;
    // Right after the first row, everybody learns what cheese is good for.
    const hasFood = x === firstRow || random() < 0.6;
    const portions = hasFood ? 1 + Math.floor(figureCount / 4) : 0;
    for (let portion = 0; portion < portions; portion++) {
      const lane = drawFrom(random, free);
      free = free.filter((other) => Math.abs(other - lane) > 1);
      food.push(placeOf(x + way / 2, lane));
    }
    before = row;
    x += way;
  }
  return { rubbish, food };
}

/** Everybody has to jump. Later on, some of the pieces are bins. */
function drawFence(random: Random, laneCount: number, share: number): Row {
  const row = Array.from({ length: laneCount }, (): RubbishKind => "FENCE");
  const binCount = share < 0.35 ? 0 : drawInteger(random, 0, 2);
  for (let count = 0; count < binCount; count++) {
    row[drawInteger(random, 0, laneCount - 1)] = "BIN";
  }
  return row;
}

/** Most lanes are blocked, but never so that nobody gets to a free one in time. */
function drawGaps(random: Random, laneCount: number, before: Row): Row {
  const lanes = Array.from({ length: laneCount }, (_, lane) => lane);
  const isFirst = before.length === 0;
  for (;;) {
    let free: readonly number[] = lanes;
    const row: (RubbishKind | undefined)[] = lanes.map(() => undefined);
    const blocked = laneCount - (isFirst ? 2 : drawInteger(random, 1, 2));
    for (let count = 0; count < blocked; count++) {
      const lane = drawFrom(random, free);
      free = free.filter((other) => other !== lane);
      row[lane] = !isFirst && random() < 0.6 ? "BIN" : "SACK";
    }
    const isOpen = (kind?: RubbishKind) => kind !== "BIN";
    const isClose = lanes.every(
      (lane) =>
        !isOpen(before[lane]) ||
        row.some((kind, other) => isOpen(kind) && Math.abs(other - lane) <= 2),
    );
    if (isClose) return row;
  }
}
