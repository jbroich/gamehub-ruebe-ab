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
/** Further away from the middle, there is no plate below the feet anymore. */
const plateReach = 0.55;
/** On a bridge, the railing is in the way to both sides. */
const bridgeShare = { x: 0.5, z: 0.7 };

interface Place {
  readonly figure: number;
  readonly x: number;
  readonly z: number;
}

/**
 * Two stand side by side. Behind them, the tall ones look through the gaps: in
 * the middle, on the left and on the right. The last one of six looks over the
 * head of the widest.
 */
function standTogether(
  figures: readonly number[],
  sizes: readonly Size[],
): Place[] {
  const reachOf = (figure: number) =>
    crowding * (sizes[figure]?.halfWidth ?? 0);
  const heightOf = (figure: number) => sizes[figure]?.height ?? 0;
  const smallFirst = figures.toSorted(
    (one, other) => heightOf(one) - heightOf(other) || one - other,
  );
  const front = smallFirst.slice(0, 2);
  const [wide = 0, lean = 0] = front.toSorted(
    (one, other) => reachOf(other) - reachOf(one),
  );
  const gap = reachOf(wide) - reachOf(lean);
  const windows = [
    { x: gap, row: 1 },
    { x: gap - 2 * reachOf(wide), row: 1 },
    { x: gap + 2 * reachOf(lean), row: 1 },
    { x: gap - reachOf(wide), row: 2 },
  ];
  const behind = smallFirst.slice(2).flatMap((figure, position) => {
    const window = windows[position];
    return window ? { figure, ...window } : [];
  });
  const places = [
    { figure: wide, x: gap - reachOf(wide), row: 0 },
    { figure: lean, x: gap + reachOf(lean), row: 0 },
    ...behind,
  ];
  const lastRow = Math.max(...places.map(({ row }) => row));
  return places.map(({ figure, x, row }) => ({
    figure,
    x,
    z: (lastRow / 2 - row) * rowDistance,
  }));
}

/**
 * Finds a place for every figure, so that nobody hides anybody else on the same
 * pad. The same pads always lead to the same places.
 * @param pads By the number of the figure, like the sizes
 */
export function arrangeFigures(
  pads: readonly number[],
  sizes: readonly Size[],
): Offset[] {
  const offsets: Offset[] = pads.map(() => alone);
  for (const pad of new Set(pads)) {
    const figures = [...pads.keys()].filter((figure) => pads[figure] === pad);
    if (figures.length === 1) continue;
    const isOnBridge = district[pad]?.area === "CANAL";
    const places = standTogether(figures, sizes);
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

/**
 * Finds a place for every die in front of whoever threw it, compared to the
 * ground of the pad. Several of them lie in the order of the figures.
 */
export function arrangeDice(
  pads: readonly number[],
  offsets: readonly Offset[],
): Offset[] {
  const xOf = (figure: number) => offsets[figure]?.x ?? 0;
  return pads.map((pad, figure) => {
    const gang = [...pads.keys()]
      .filter((other) => pads[other] === pad)
      .sort((one, other) => xOf(one) - xOf(other));
    const column = gang.indexOf(figure) - (gang.length - 1) / 2;
    const place = district[pad];
    // On containers and ramps, and next to the canal, there is little room.
    const isCramped = !place || place.y > 0 || (place.z > 5.8 && place.z < 13);
    if (isCramped) return { x: column * 0.75 - 0.15, y: padHeight, z: 0.68 };
    const aside = gang.length === 1 ? -0.55 : 0;
    const front = gang.length > 2 ? 1.75 : 1.35;
    return { x: column * dieDistance + aside, y: 0, z: front };
  });
}
