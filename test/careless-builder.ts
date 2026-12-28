import {
  canDrop,
  findHookX,
  type Site,
} from "../src/shared/minigames/crate-craze.ts";
import { shapeOf } from "../src/shared/minigames/crate-tower.ts";

/**
 * Whether somebody lets go who puts every crate a bit further to the right. That
 * ends badly, no matter how the numbers of the game change.
 */
export function wantsToDrop(site: Site, step: number): boolean {
  if (!canDrop(site, step)) return false;
  const x = findHookX(site, step, 0);
  const offset = x - shapeOf(site.tower).top.x;
  // Once the hook does not reach any further, all of them go there.
  const isFarOut = x > 0.65 && offset < 0.36;
  return isFarOut || (offset > 0.12 && offset < 0.36);
}
