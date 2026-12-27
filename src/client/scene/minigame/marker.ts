import { Group } from "three";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, layDown } from "../ink/parts.ts";
import { createRing } from "../shapes/geometries.ts";
import type { Workshop } from "./minigame-scene.ts";

const radius = 0.56;

/**
 * A ring on the ground around the own figure. It stays down there during a jump,
 * so it also shows where that ends.
 */
export function buildMarker(
  { baker, materials }: Workshop,
  color: string,
): Group {
  const plan = new Group();
  const add = (thickness: number, color: string, height: number) => {
    const paint = flat(color, { isPulledForward: true });
    const ring = addDecal(plan, createRing(radius, thickness, 6), paint);
    // Flat like paint, so that it never covers a boot.
    layDown(ring).scale.z = 0.05;
    ring.position.y = height;
  };
  add(0.085, palette.ink, 0.012);
  add(0.05, color, 0.02);
  return materials.createGroup(baker.bake(plan));
}
