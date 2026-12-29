import { MathUtils } from "three";
import { figureDesigns, type FigureName } from "../figures/cast.ts";
import type { FlatPoint } from "../shapes/geometries.ts";

/** How a scarf is tied. All lengths are in the coordinates of the design. */
export interface ScarfFit {
  /** Where the cloth goes around, and how wide the body is there. */
  readonly height: number;
  readonly radius: number;
  /** How much wider the lower one of both turns is, for a steep slope. */
  readonly flare?: number;
  /** Around the vertical axis: 0 is in front, a quarter turn is on the left. */
  readonly knotAt: number;
  readonly backAt: number;
  /** How long the end below the knot is, and the one behind. */
  readonly lengths: readonly [front: number, back: number];
  /** Whatever is worn below the scarf, as radius and height from the bottom. */
  readonly clothes?: readonly FlatPoint[];
}

/**
 * Below the face of everybody who has something like a neck. An onion has its
 * neck on top, so that is where the scarf belongs. Further down, it would look
 * like a lifebelt around his belly.
 */
export const scarfFits: Readonly<Record<FigureName, ScarfFit>> = {
  KNARZ: {
    ...{ height: 1.94, radius: 0.36, flare: 0.16, lengths: [0.7, 1] },
    ...{ knotAt: 0.95, backAt: -2.5 },
  },
  ZUNDER: {
    ...{ height: 1.64, radius: 0.34, lengths: [0.75, 1.05] },
    ...{ knotAt: 0.55, backAt: -2.6 },
  },
  BARON: {
    ...{ height: 1.72, radius: 0.53, lengths: [0.8, 1.05] },
    ...{ knotAt: 0.5, backAt: -2.6 },
    clothes: [
      [0.8, 0.42],
      [0.74, 0.8],
      [0.68, 1.2],
      [0.59, 1.62],
      [0.52, 1.8],
    ],
  },
  SPLITTER: {
    ...{ height: 1.98, radius: 0.3, lengths: [0.75, 1.05] },
    ...{ knotAt: 0.55, backAt: -2.6 },
    clothes: [
      [0.36, 1.22],
      [0.36, 1.94],
    ],
  },
  LOCKE: {
    ...{ height: 1.08, radius: 0.44, lengths: [0.56, 0.76] },
    ...{ knotAt: 0.55, backAt: -2.6 },
    clothes: [
      [0.56, 0.6],
      [0.6, 1],
      [0.52, 1.2],
    ],
  },
  KOLBEN: {
    ...{ height: 1.6, radius: 0.52, lengths: [0.74, 0.95] },
    ...{ knotAt: 0.5, backAt: -2.6 },
    clothes: [
      [0.52, 0.9],
      [0.56, 1.6],
      [0.56, 1.96],
    ],
  },
};

function radiusOn(profile: readonly FlatPoint[], height: number): number {
  for (const [index, [radius, top]] of profile.entries()) {
    const below = profile[index - 1];
    if (height > top) continue;
    if (!below) return index === 0 && height < top ? 0 : radius;
    const share = (height - below[1]) / (top - below[1]);
    return MathUtils.lerp(below[0], radius, share);
  }
  return 0;
}

/** How wide somebody is at this height, with everything they wear. */
export function girthAt(name: FigureName, height: number): number {
  const { clothes = [] } = scarfFits[name];
  const { profile } = figureDesigns[name].body;
  return Math.max(radiusOn(profile, height), radiusOn(clothes, height));
}
