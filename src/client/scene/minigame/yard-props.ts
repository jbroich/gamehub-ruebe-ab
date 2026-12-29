import type { Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import {
  addDecal,
  addPart,
  addRodDecal,
  layDown,
  type Position,
  toVector,
} from "../ink/parts.ts";
import { createPanel } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

/** What every minigame has around it that is played outside. */

/** The sky in hard stripes, as everywhere in the district. */
const skyStripes = [
  { color: "#ef8a24", bottom: 0 },
  { color: "#d1531f", bottom: 7.6 },
  { color: "#96301f", bottom: 9.6 },
  { color: "#5a1f2c", bottom: 11.6 },
] as const;

/** @param options.leftX Closes the left side as well, if a camera looks there. */
export function addSunset(
  yard: Object3D,
  { backZ = -15.5, leftX }: { backZ?: number; leftX?: number } = {},
): void {
  for (const { color, bottom } of skyStripes) {
    const stripe = createPanel(120, 20);
    const height = bottom + 10;
    // The upper ones lie in front of the lower ones.
    const nearer = bottom * 0.01;
    addDecal(yard, stripe, flat(color), [0, height, backZ + nearer]);
    if (leftX === undefined) continue;
    const place: Position = [leftX + nearer, height, 0];
    addDecal(yard, stripe, flat(color), place).rotation.y = Math.PI / 2;
  }
}

/** Asphalt, with cracks between the given edges. */
export function addStreet(
  yard: Object3D,
  options: {
    seed: number;
    left: number;
    right: number;
    back: number;
    front: number;
    /** Of the ground, and of the cracks in it */
    colors?: readonly [ground: string, crack: string];
  },
): void {
  const { colors: [groundColor, crackColor] = ["#4b7a86", "#264752"] } =
    options;
  const street = createPanel(80, 44);
  layDown(addPart(yard, street, cel(groundColor), [0, 0, 6]));
  const { seed, left, right, back, front } = options;
  const { between } = createRandom(seed);
  for (let crack = 0; crack < 16; crack++) {
    let [x, z] = [between(left, right), between(back, front)];
    let heading = between(0, 2 * Math.PI);
    for (let part = 0; part < 4; part++) {
      const length = between(0.2, 0.55);
      const to = [
        x + Math.cos(heading) * length,
        z + Math.sin(heading) * length,
      ] as const;
      if (to[0] > right || to[1] < back) break;
      const paint = flat(crackColor);
      const from = toVector([x, 0.004, z]);
      addRodDecal(yard, from, toVector([to[0], 0.004, to[1]]), 0.012, paint);
      [x, z] = to;
      heading += between(-0.9, 0.9);
    }
  }
}
