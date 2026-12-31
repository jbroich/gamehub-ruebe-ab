// How a stack of upright barrels with boards in between stands and falls. There is
// one rule, so that everybody sees at a glance why a barrel is red: every board
// needs something below it on both sides of its middle. The barrel in the middle
// does that alone, and the two outer ones do it together. With a single outer one,
// the board tips over to the other side, and an empty layer carries nothing.
//
// So only the barrels that are gone matter, never how or when somebody pulls.

/** Every length is in meters. */
export const stackSizes = {
  barrel: { radius: 0.36, height: 0.86 },
  board: { halfWidth: 1.42, height: 0.1 },
  /** From the middle of one barrel to the middle of the next one. */
  distance: 0.95,
  /** A tray of eggs lies on top, because somebody has to suffer. */
  tray: { halfWidth: 0.62, height: 0.2 },
} as const;

/** How many barrels stand next to each other, and on top of each other. */
export const columnCount = 3;
export const layerCount = 4;
export const slotCount = columnCount * layerCount;

/**
 * Whether there still is a barrel, by the number of the slot. Slots are counted
 * from the lower left, row by row.
 */
export type Barrels = readonly boolean[];

const slots = Array.from({ length: slotCount }, (_, slot) => slot);

export function createBarrels(missing: readonly number[]): Barrels {
  return slots.map((slot) => !missing.includes(slot));
}

export function layerOf(slot: number): number {
  return Math.floor(slot / columnCount);
}

/** How far a slot is from the middle of its board. */
export function placeOf(slot: number): number {
  return columnOf(slot) * stackSizes.distance;
}

/** -1 for the left column, 0 for the one in the middle, 1 for the right one. */
function columnOf(slot: number): number {
  return (slot % columnCount) - (columnCount - 1) / 2;
}

/** The barrels that are still there in a layer, from left to right. */
export function listSlots(barrels: Barrels, layer: number): number[] {
  return slots.filter((slot) => barrels[slot] && layerOf(slot) === layer);
}

export function takeBarrel(barrels: Barrels, slot: number): Barrels {
  return barrels.map((isThere, other) => isThere && other !== slot);
}

/** Why a layer cannot carry anything anymore. */
export interface Failure {
  readonly layer: number;
  /**
   * To which side everything above it tips over: 1 to the right, -1 to the left,
   * and 0 if there is nothing left below it at all.
   */
  readonly side: -1 | 0 | 1;
}

/** Nothing as long as everything holds. */
export function findFailure(barrels: Barrels): Failure | undefined {
  for (let layer = 0; layer < layerCount; layer++) {
    const columns = listSlots(barrels, layer).map(columnOf);
    if (columns.length === 0) return { layer, side: 0 };
    if (columns.every((column) => column < 0)) return { layer, side: 1 };
    if (columns.every((column) => column > 0)) return { layer, side: -1 };
  }
  return undefined;
}

/** What happens to whoever pulls out a barrel. */
export type Verdict =
  | "HOLDS"
  /** It holds, but nothing else in this layer will do so afterwards. */
  | "TIGHT"
  | "FALLS";

export function judgePull(barrels: Barrels, slot: number): Verdict {
  const left = takeBarrel(barrels, slot);
  if (findFailure(left)) return "FALLS";
  return countSpares(left, layerOf(slot)) > 0 ? "HOLDS" : "TIGHT";
}

/** Everything that can be pulled without making it fall. */
export function listSafeSlots(barrels: Barrels): number[] {
  return slots.filter(
    (slot) => barrels[slot] && !findFailure(takeBarrel(barrels, slot)),
  );
}

/**
 * How many barrels a layer can lose at most, one after another: two if it is full,
 * and one if an outer one is missing.
 */
export function countSpares(barrels: Barrels, layer: number): number {
  const safe = listSafeSlots(barrels).filter((slot) => layerOf(slot) === layer);
  return Math.max(
    0,
    ...safe.map((slot) => 1 + countSpares(takeBarrel(barrels, slot), layer)),
  );
}

/** The same for the whole stack. With 0, everything that is left is red. */
export function countAllSpares(barrels: Barrels): number {
  let sum = 0;
  for (let layer = 0; layer < layerCount; layer++) {
    sum += countSpares(barrels, layer);
  }
  return sum;
}

/**
 * How whoever has the turn stands, as far as somebody can see who thinks so many
 * pulls ahead: 1 if they win, -1 if they lose, and 0 if nobody knows yet.
 */
export function foresee(barrels: Barrels, pulls: number): -1 | 0 | 1 {
  const safe = listSafeSlots(barrels);
  if (safe.length === 0) return -1;
  if (pulls === 0) return 0;
  const chances = safe.map((slot) =>
    foresee(takeBarrel(barrels, slot), pulls - 1),
  );
  if (chances.includes(-1)) return 1;
  return chances.every((chance) => chance === 1) ? -1 : 0;
}
