import { MathUtils } from "three";
import { district } from "../../../shared/map.ts";
import { padHeight } from "../district/pads.ts";
import type { Look } from "./looks.ts";

/** Compared to where someone stands who has the pad for themselves. */
export interface Offset {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

type Size = Pick<Look, "halfWidth" | "height">;

export const alone: Offset = { x: 0, y: 0, z: 0 };

/** Elbows may overlap, faces may not. */
const crowding = 0.85;
const rowDistance = 1;
/** By how much somebody has to be taller to look over the heads of others. */
const leastView = 0.25;
/** Further away from the middle, there is no plate below the feet anymore. */
const plateReach = 0.55;
/** On a bridge, the railing is in the way to both sides. */
const bridgeShare = { x: 0.5, z: 0.7 };

interface Place {
  readonly figure: number;
  readonly x: number;
  readonly z: number;
}

/** The widest of them stands in the middle, or on the left of two. */
function sortFrontRow(
  figures: readonly number[],
  reachOf: (figure: number) => number,
): number[] {
  const [wide, ...others] = figures.toSorted(
    (one, other) => reachOf(other) - reachOf(one),
  );
  if (wide === undefined) return [];
  return others.length < 2 ? [wide, ...others] : others.toSpliced(1, 0, wide);
}

/**
 * Two stand side by side, and three in front of six. Behind them, the tall ones
 * look through the gaps, or stand next to them if nobody could see them there.
 * Whoever has the turn always stands in front.
 */
function standTogether(
  figures: readonly number[],
  sizes: readonly Size[],
  turn: number | undefined,
): Place[] {
  const reachOf = (figure: number) =>
    crowding * (sizes[figure]?.halfWidth ?? 0);
  const heightOf = (figure: number) => sizes[figure]?.height ?? 0;
  const importantFirst = figures.toSorted(
    (one, other) =>
      Number(other === turn) - Number(one === turn) ||
      heightOf(one) - heightOf(other) ||
      one - other,
  );
  const frontCount = figures.length < 6 ? 2 : 3;
  const front = sortFrontRow(importantFirst.slice(0, frontCount), reachOf);
  const behind = importantFirst.slice(frontCount).reverse();

  const z = behind.length > 0 ? rowDistance / 2 : 0;
  const width = front.reduce((sum, figure) => sum + 2 * reachOf(figure), 0);
  let edge = -width / 2;
  const places: Place[] = [];
  const gaps: number[] = [];
  for (const figure of front) {
    places.push({ figure, x: edge + reachOf(figure), z });
    edge += 2 * reachOf(figure);
    gaps.push(edge);
  }
  // Behind the last one, there is no gap, but the end of the row.
  const right = gaps.pop() ?? 0;
  const [tallest = 0] = behind;
  const hasView =
    heightOf(tallest) - Math.max(...front.map(heightOf)) > leastView;
  const sides = [right, -width / 2];
  const windows = hasView ? [...gaps, ...sides] : [...sides, ...gaps];
  for (const [position, figure] of behind.entries()) {
    places.push({ figure, x: windows[position] ?? 0, z: z - rowDistance });
  }
  return places;
}

/**
 * Finds a place for every figure, so that nobody hides anybody else on the same
 * pad. The same pads always lead to the same places.
 * @param pads By the number of the figure, like the sizes
 * @param turn The figure that has the turn
 */
export function arrangeFigures(
  pads: readonly number[],
  sizes: readonly Size[],
  turn?: number,
): Offset[] {
  const offsets: Offset[] = pads.map(() => alone);
  for (const pad of new Set(pads)) {
    const figures = [...pads.keys()].filter((figure) => pads[figure] === pad);
    if (figures.length === 1) continue;
    const isOnBridge = district[pad]?.area === "CANAL";
    const places = standTogether(figures, sizes, turn);
    for (const [position, { figure, x, z }] of places.entries()) {
      // Two on a bridge do not fit next to each other either.
      const step = figures.length === 2 ? 0.4 - position * 0.8 : z;
      offsets[figure] = isOnBridge
        ? { x: x * bridgeShare.x, y: 0, z: step * bridgeShare.z }
        : { x, y: Math.abs(x) > plateReach ? -padHeight : 0, z };
    }
  }
  return offsets;
}

const dieDistance = 0.9;
/** On a plate, they have to lie closer together. */
const crampedDieDistance = 0.76;

/**
 * Finds a place for both dice in front of whoever throws them, compared to the
 * ground of the pad.
 * @param offset Where the figure stands on this pad
 * @param isAlone Whether nobody else is on the pad who would hide the dice.
 */
export function arrangeDice(
  pad: number,
  offset: Offset,
  isAlone: boolean,
): [Offset, Offset, Offset] {
  const place = district[pad];
  // On containers and ramps, and next to the canal, there is little room.
  const isCramped = !place || place.y > 0 || (place.z > 5.8 && place.z < 13);
  const reach = (isCramped ? crampedDieDistance : dieDistance) / 2;
  const middle = isCramped
    ? { x: MathUtils.clamp(offset.x, -0.1, 0.1), y: padHeight, z: 0.6 }
    : { x: offset.x, y: 0, z: isAlone ? 1.35 : 1.75 };
  return [
    { ...middle, x: middle.x - reach },
    { ...middle, x: middle.x + reach },
    // The third one is rare. It lies in front of the other two.
    { ...middle, z: middle.z + reach * 1.7 },
  ];
}
