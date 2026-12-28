/**
 * Puts whoever watches an example into the place of its star, so that everybody
 * sees themselves doing it right. The two of them change places.
 * @param list One entry for each position of the round that follows
 * @param own The own position in that round, or -1
 */
export function castDemo<Item>(
  list: readonly Item[],
  own: number,
  star: number,
): Item[] {
  return list.map((item, position) => {
    if (own < 0) return item;
    if (position === star) return list[own] ?? item;
    return position === own ? (list[star] ?? item) : item;
  });
}
