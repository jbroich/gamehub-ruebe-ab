/**
 * How many figures the smaller team has in games of uneven teams. They always
 * come first in the order of the pawns, and the larger team follows.
 */
export function countSmallerTeam(figureCount: number): number {
  return figureCount < 6 ? 1 : 2;
}
