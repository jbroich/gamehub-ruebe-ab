/** Returns the next number from 0 up to, but not including, 1. */
export type Random = () => number;

/** The same seed always leads to the same numbers, so every game can be replayed. */
export function createRandom(seed: number): Random {
  // Mulberry32. Good enough for dice, and its whole state is a single number.
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Draws a whole number. Both limits can be drawn, too. */
export function drawInteger(random: Random, from: number, to: number): number {
  return from + Math.floor(random() * (to - from + 1));
}

export function drawFrom<Item>(random: Random, items: readonly Item[]): Item {
  const item = items[drawInteger(random, 0, items.length - 1)];
  if (item === undefined) throw new Error("There is nothing to draw from");
  return item;
}
