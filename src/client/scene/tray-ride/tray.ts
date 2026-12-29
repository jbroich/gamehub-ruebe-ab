import type { Bone } from "three";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown } from "../ink/parts.ts";
import { flat } from "../ink/paint.ts";
import type { Pieces } from "../minigame/pieces.ts";
import { createBox, createDisc, createPanel } from "../shapes/geometries.ts";

const [width, length] = [1.02, 1.4];
/** How high somebody sits on it. */
export const seatHeight = 0.09;

/** A baking tray that has seen better days. It looks to the south. */
export function addTray(pieces: Pieces, color: string): Bone {
  const joint = pieces.add((tray) => {
    const steel = cel("#4c4656");
    addPart(tray, createBox(width, 0.05, length, 0.02), steel, [0, 0.045, 0]);
    // The rim has the color of whoever sits on it.
    const paint = cel(color);
    for (const side of [-1, 1]) {
      addPart(tray, createBox(0.09, 0.15, length + 0.06, 0.03), paint, [
        side * (width / 2),
        0.1,
        0,
      ]);
      addPart(tray, createBox(width + 0.06, 0.15, 0.09, 0.03), paint, [
        0,
        0.1,
        side * (length / 2),
      ]);
    }
    const handle = createBox(0.44, 0.08, 0.1, 0.03);
    addPart(tray, handle, cel(palette.steel), [0, 0.16, length / 2 + 0.06]);
    // Somebody burnt a pizza on it, and nobody ever got it off.
    for (const [x, z, size] of [
      [-0.2, -0.32, 0.17],
      [0.24, 0.4, 0.12],
      [0.1, -0.5, 0.08],
    ] as const) {
      const stain = createDisc(size, 12);
      layDown(addDecal(tray, stain, flat("#7a4a28"), [x, 0.073, z]));
    }
    const shine = createPanel(0.08, 0.7);
    layDown(addDecal(tray, shine, flat("#8f889c"), [-0.36, 0.073, 0.1]));
  });
  joint.rotation.order = "YXZ";
  return joint;
}
