import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import {
  createBlock,
  createCutout,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";

/** Wide enough for whoever has the widest feet. */
export const crateWidth = 1.14;
const depth = 0.96;
/** In parts of the height of the crate, compared to its middle. */
const cloth: readonly FlatPoint[] = [
  [-0.22, 0.38],
  [0.98, 0.32],
  [0.7, 0.08],
  [0.95, -0.2],
  [-0.22, -0.14],
];

/**
 * A single turf, as everybody counts them on the stage: a flat crate with a flag
 * on its front, in the color of its owner. A gift comes in yellow with a ribbon.
 * Its origin is in the middle of it.
 */
export function buildTurfCrate(
  crate: Thing,
  { color, height, isGift }: { color: string; height: number; isGift: boolean },
): void {
  const body = cel(isGift ? palette.acid : color);
  const edge = cel(isGift ? palette.red : palette.oldWood);
  addPart(crate, createBlock(crateWidth * 0.97, height * 0.98, depth), body);
  // The posts at the corners say that these are crates, and not just stripes.
  for (const side of [-1, 1]) {
    addPart(crate, createBlock(0.1, height, 0.06), edge, [
      side * (crateWidth / 2 - 0.05),
      0,
      depth / 2,
    ]);
  }
  if (isGift) {
    addPart(crate, createBlock(0.13, height * 1.02, depth * 1.03), edge);
  }
  const front = depth / 2 + 0.012;
  const [x, scale] = [isGift ? -0.3 : -0.08, height * 0.95];
  addDecal(crate, createPanel(0.035, height * 0.76), flat(palette.ink), [
    x - 0.22 * scale,
    0,
    front,
  ]);
  const corners = cloth.map(
    ([across, up]) => [x + across * scale, up * scale] as const,
  );
  addDecal(crate, createCutout(corners), flat(palette.bone), [
    0,
    0,
    front + 0.004,
  ]);
}
