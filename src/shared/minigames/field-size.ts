import { round } from "../movement.ts";

// Six figures on the field of four are a crowd: nobody finds themselves, and
// nobody gets past anybody. So all games give them more room in the same way.

/** By how much a field grows, compared to the one for four figures. */
export interface FieldGrowth {
  readonly width: number;
  readonly depth: number;
  /** For whatever is as wide as deep, such as a round floor. */
  readonly radius: number;
}

/**
 * Six get one and a half times the area, five a quarter more. Most of it goes
 * into the width: pictures are wide, so the camera can stay where it is, and
 * everybody appears almost as large as before.
 */
const growths: Readonly<Record<number, FieldGrowth>> = {
  5: { width: 1.18, depth: 1.06, radius: 1.12 },
  6: { width: 1.34, depth: 1.12, radius: 1.22 },
};
const usual: FieldGrowth = { width: 1, depth: 1, radius: 1 };

export function findGrowth(figureCount: number): FieldGrowth {
  return growths[figureCount] ?? usual;
}

/** The field for so many figures, in whole millimeters on both sides. */
export function growField(
  { halfWidth, halfDepth }: { halfWidth: number; halfDepth: number },
  figureCount: number,
): { halfWidth: number; halfDepth: number } {
  const { width, depth } = findGrowth(figureCount);
  return {
    halfWidth: round(halfWidth * width),
    halfDepth: round(halfDepth * depth),
  };
}
