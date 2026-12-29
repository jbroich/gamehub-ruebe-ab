import { MathUtils } from "three";
import { district, type Pad } from "../../../shared/map.ts";
import {
  findSpots,
  groundHeight,
  padHeight,
  padRadius,
} from "../district/pads.ts";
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
/**
 * How far from the middle of a plate both feet are still on it, and from where on
 * both are next to it. In between, somebody would stand on its edge.
 */
const plate = { on: padRadius - 0.14, beside: padRadius + 0.22 };
/** From the middle of a body to its back, more or less */
const bodyReach = 0.2;
/** How far somebody goes aside at most to stand firmly, step by step */
const mostAside = 0.6;
const mostAlong = 0.4;
const smallStep = 0.05;
/** Rather a long way for everybody than one of them on an edge */
const costOfEdge = 10;
const costOfCrowd = 2;
/** Nobody comes closer to somebody in the same row for that than this share. */
const leastDistance = 0.85;
/** Nor does anybody hide behind somebody in the other row. */
const leastWindow = 0.33;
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

/** Figures that must not be hidden by others */
export interface Important {
  readonly turn?: number | undefined;
  readonly own?: number | undefined;
}

/**
 * Two stand side by side, and three in front of six. Behind them, the tall ones
 * look through the gaps, or stand next to them if nobody could see them there.
 * Whoever has the turn always stands in front, and so does the own figure.
 */
function standTogether(
  figures: readonly number[],
  sizes: readonly Size[],
  { turn, own }: Important,
): Place[] {
  const reachOf = (figure: number) =>
    crowding * (sizes[figure]?.halfWidth ?? 0);
  const heightOf = (figure: number) => sizes[figure]?.height ?? 0;
  const importantFirst = figures.toSorted(
    (one, other) =>
      Number(other === turn) - Number(one === turn) ||
      Number(other === own) - Number(one === own) ||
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

type Ground = "PAD" | "GROUND";

/** What matters for the feet of whoever is on a pad */
interface Surroundings {
  readonly plates: readonly Pad[];
  /** What stands on them */
  readonly spots: ReturnType<typeof findSpots>;
}

/** What is below somebody, unless it is an edge or something stands there */
function findGround(
  { y }: Pad,
  { plates, spots }: Surroundings,
  x: number,
  z: number,
): Ground | undefined {
  const isTaken = spots.some(
    (spot) => Math.hypot(spot.x - x, spot.z - z) < spot.reach + bodyReach,
  );
  if (isTaken) return undefined;
  let found: Ground = "GROUND";
  for (const other of plates) {
    if (Math.abs(other.y - y) > 0.05) continue;
    const distance = Math.hypot(other.x - x, other.z - z);
    if (distance <= plate.on) found = "PAD";
    else if (distance < plate.beside) return undefined;
  }
  return found;
}

interface Stand extends Place {
  /** Missing on the edge of a plate and in the middle of a sign */
  readonly ground: Ground | undefined;
}

/**
 * Lets nobody stand on the edge of a plate, no matter if it is the one of this
 * pad or of the next one. A row goes forwards or backwards as a whole, and each
 * of them aside, as little as possible.
 */
function standFirmly(
  pad: Pad,
  places: readonly Place[],
  reachOf: (figure: number) => number,
): Stand[] {
  const plates = district.filter(
    (other) => Math.hypot(other.x - pad.x, other.z - pad.z) < 5,
  );
  const surroundings = { plates, spots: plates.flatMap(findSpots) };
  const settle = (row: readonly Place[], others: readonly Place[]) => {
    let best: { stands: Stand[]; cost: number } | undefined;
    for (const along of stepsUpTo(mostAlong)) {
      const stands: Stand[] = [];
      let cost = Math.abs(along);
      for (const [position, { figure, x, z }] of row.entries()) {
        const sameRow = [...stands, ...row.slice(position + 1)];
        const isFree = (wanted: number) =>
          sameRow.every(
            (other) =>
              Math.abs(other.x - wanted) >=
              leastDistance * (reachOf(figure) + reachOf(other.figure)),
          ) &&
          others.every((other) => Math.abs(other.x - wanted) >= leastWindow);
        const findAt = (aside: number) =>
          findGround(pad, surroundings, pad.x + x + aside, pad.z + z + along);
        const firm = stepsUpTo(mostAside).filter((step) => findAt(step));
        const free = firm.find((step) => step === 0 || isFree(x + step));
        // Better too close to somebody than on an edge
        const aside = free ?? firm[0] ?? 0;
        const ground = findAt(aside);
        cost += Math.abs(aside);
        if (free === undefined) cost += ground ? costOfCrowd : costOfEdge;
        stands.push({ figure, x: x + aside, z: z + along, ground });
      }
      if (!best || cost < best.cost) best = { stands, cost };
    }
    return best?.stands ?? [];
  };
  const frontZ = Math.max(...places.map(({ z }) => z));
  const front = places.filter(({ z }) => z === frontZ);
  const behind = places.filter(({ z }) => z !== frontZ);
  const settledFront = settle(front, behind);
  return [...settledFront, ...settle(behind, settledFront)];
}

/** 0 first, then further and further to both sides */
function stepsUpTo(most: number): number[] {
  const count = Math.round(most / smallStep);
  return Array.from({ length: count * 2 + 1 }, (_, index) =>
    index % 2 ? ((index + 1) / 2) * smallStep : (-index / 2) * smallStep,
  );
}

/** Between two next to each other, and how far the rows are from the middle */
const startSpace = 2.05;
const startRows = { front: 0.75, behind: -0.45 };

/** The small ones in front, and the tall ones look through their gaps. */
function arrangeStart(sizes: readonly Size[]): Offset[] {
  const byHeight = [...sizes.keys()].toSorted(
    (one, other) =>
      (sizes[one]?.height ?? 0) - (sizes[other]?.height ?? 0) || one - other,
  );
  const frontCount =
    sizes.length < 4 ? sizes.length : Math.ceil(sizes.length / 2);
  const rows = [byHeight.slice(0, frontCount), byHeight.slice(frontCount)];
  // Equally long rows would stand right behind each other.
  const shift = rows[0]?.length === rows[1]?.length ? startSpace / 4 : 0;
  const slots: Offset[] = sizes.map(() => alone);
  for (const [row, figures] of rows.entries()) {
    for (const [position, figure] of figures.entries()) {
      const x = (position - (figures.length - 1) / 2) * startSpace;
      slots[figure] = {
        x: x + (row === 0 ? -shift : shift),
        y: 0,
        z: row === 0 ? startRows.front : startRows.behind,
      };
    }
  }
  return slots;
}

/**
 * Finds a place for every figure, so that nobody hides anybody else on the same
 * pad. The same pads always lead to the same places.
 * @param pads By the number of the figure, like the sizes
 */
export function arrangeFigures(
  pads: readonly number[],
  sizes: readonly Size[],
  important: Important = {},
): Offset[] {
  const offsets: Offset[] = pads.map(() => alone);
  const slots = arrangeStart(sizes);
  for (const number of new Set(pads)) {
    if (district[number]?.kind === "START") {
      // Everybody keeps their own place, no matter who has left already.
      for (const [figure, pad] of pads.entries()) {
        if (pad === number) offsets[figure] = slots[figure] ?? alone;
      }
      continue;
    }
    const figures = [...pads.keys()].filter(
      (figure) => pads[figure] === number,
    );
    const pad = district[number];
    if (!pad || figures.length === 1) continue;
    const places = standTogether(figures, sizes, important);
    if (pad.area !== "CANAL") {
      const reachOf = (figure: number) =>
        crowding * (sizes[figure]?.halfWidth ?? 0);
      for (const { figure, x, z, ground } of standFirmly(
        pad,
        places,
        reachOf,
      )) {
        const height = ground === "GROUND" ? groundHeight : padHeight;
        offsets[figure] = { x, y: height - padHeight, z };
      }
      continue;
    }
    for (const [position, { figure, x, z }] of places.entries()) {
      // Two on a bridge do not fit next to each other either.
      const step = figures.length === 2 ? 0.4 - position * 0.8 : z;
      offsets[figure] = {
        x: x * bridgeShare.x,
        y: 0,
        z: step * bridgeShare.z,
      };
    }
  }
  return offsets;
}

const dieDistance = 0.9;
/** On a plate, they have to lie closer together. */
const crampedDieDistance = 0.76;

/**
 * Finds a place for all dice in front of whoever throws them, compared to the
 * ground of the pad.
 * @param offset Where the figure stands on this pad
 * @param isAlone Whether nobody else is on the pad who would hide the dice.
 */
export function arrangeDice(
  pad: number,
  offset: Offset,
  isAlone: boolean,
  count = 2,
): Offset[] {
  const place = district[pad];
  if (place?.kind === "START") {
    return Array.from({ length: count }, (_, index) => ({
      x: offset.x + (index - (count - 1) / 2) * dieDistance,
      y: padHeight,
      z: 1.5,
    }));
  }
  // On containers and ramps, and next to the canal, there is little room.
  const isCramped = !place || place.y > 0 || (place.z > 5.15 && place.z < 13);
  const distance = isCramped ? crampedDieDistance : dieDistance;
  const middle = isCramped
    ? {
        x: MathUtils.clamp(offset.x, -0.1, 0.1),
        y: place ? padHeight : 0,
        z: 0.6,
      }
    : { x: offset.x, y: 0, z: isAlone ? 1.35 : 1.75 };
  return Array.from({ length: count }, (_, index) => ({
    ...middle,
    x: middle.x + (index - (count - 1) / 2) * distance,
  }));
}
