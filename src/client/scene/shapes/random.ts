export interface Random {
  between(low: number, high: number): number;
  pick<Item>(list: readonly Item[]): Item;
}

/**
 * Always the same numbers for the same seed. The cracks in the street and the
 * bricks of the hall are part of the approved look, so they must not change
 * from one visit to the next.
 */
export function createRandom(seed: number): Random {
  let state = seed;
  function next(): number {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  }
  return {
    between: (low, high) => low + next() * (high - low),
    pick<Item>(list: readonly Item[]): Item {
      const item = list[Math.floor(next() * list.length)];
      if (item === undefined) throw new Error("There is nothing to pick from");
      return item;
    },
  };
}
