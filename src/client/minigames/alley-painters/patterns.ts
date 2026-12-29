/**
 * Colors alone do not tell six figures apart for everybody, so every paint has a
 * pattern as well: on the stones, in the buckets and on the cards. They depend on
 * the position, so nobody has to know who of the gang it is.
 */
export const patternSize = 100;
/** How wide one tile of a pattern is on the ground, in meters. */
export const patternMeters = 0.8;

/** Paths for a square tile that fits next to itself, to be filled. */
export const patterns: readonly string[] = [
  // Dots
  "M25 8a17 17 0 1 0 .1 0zM75 58a17 17 0 1 0 .1 0z",
  // Stripes
  "M0 0H42L0 42zM100 0V42L42 100H0z",
  // Squares
  "M0 0H50V50H0zM50 50H100V100H50z",
  // Waves
  "M0 34Q25 4 50 34T100 34V68Q75 98 50 68T0 68z",
  // Crosses
  "M37 12H63V37H88V63H63V88H37V63H12V37H37z",
  // Triangles
  "M50 14L90 84H10z",
];

export function findPattern(position: number): string {
  return patterns[position % patterns.length] ?? "";
}
