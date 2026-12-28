import { goods } from "../../../shared/minigames/track.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { createBlock, createCylinder } from "../shapes/geometries.ts";

/** What several minigames put in the way, exactly as large as the rules say. */

interface CrateSize {
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly height: number;
}

export const barrelColors = { body: "#2c93b8", hoop: "#1f5a6c" } as const;

/** @param size In case a game needs another one than everybody else. */
export function buildCrate(
  crate: Thing,
  { halfWidth, halfDepth, height }: CrateSize = goods.crate,
): void {
  const [width, depth] = [2 * halfWidth, 2 * halfDepth];
  const thickness = 0.06;
  const inside = createBlock(width * 0.93, height * 0.93, depth * 0.93);
  addPart(crate, inside, cel(palette.oldWood));
  for (const side of [-1, 1]) {
    for (const row of [-1, 0, 1]) {
      const y = row * height * 0.34;
      const boardHeight = height * 0.27;
      const front = createBlock(width, boardHeight, thickness);
      const frontZ = side * (halfDepth - thickness / 2);
      addPart(crate, front, cel(palette.plank), [0, y, frontZ]);
      const flank = createBlock(thickness, boardHeight, depth);
      const flankX = side * (halfWidth - thickness / 2);
      addPart(crate, flank, cel("#b37c40"), [flankX, y, 0]);
    }
    for (const end of [-1, 1]) {
      const post = createBlock(0.15, height, 0.15);
      addPart(crate, post, cel(palette.darkPlank), [
        side * (halfWidth - 0.07),
        0,
        end * (halfDepth - 0.07),
      ]);
    }
  }
  for (let board = 0; board < 4; board++) {
    const lid = createBlock(width, thickness, depth * 0.225);
    addPart(crate, lid, cel(palette.palePlank), [
      0,
      height / 2 - thickness / 2 + 0.005,
      (board - 1.5) * depth * 0.255,
    ]);
  }
}

/** Its axle lies along x, so that it rolls along z. */
export function buildBarrel(barrel: Thing): void {
  const { halfWidth, halfDepth: radius } = goods.barrel;
  const lay = (length: number, thickness: number, color: string, x: number) => {
    const cylinder = createCylinder(thickness, thickness, length, 22);
    addPart(barrel, cylinder, cel(color), [x, 0, 0]).rotation.z = Math.PI / 2;
  };
  lay(2 * halfWidth - 0.02, radius - 0.03, barrelColors.body, 0);
  for (const x of [-1, 0, 1]) {
    lay(0.09, radius, barrelColors.hoop, x * (halfWidth - 0.05));
  }
  // Without anything on it, nobody would see that it rolls.
  for (const [angle, x] of [
    [0, 0.27],
    [2.2, -0.29],
    [4.1, 0.24],
  ] as const) {
    const patch = createBlock(0.3, 0.05, 0.16);
    const reach = radius - 0.035;
    addPart(barrel, patch, cel(palette.acid), [
      x,
      Math.cos(angle) * reach,
      Math.sin(angle) * reach,
    ]).rotation.x = angle;
  }
}
