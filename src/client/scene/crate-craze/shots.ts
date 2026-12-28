import { MathUtils } from "three";
import { crateCraze } from "../../../shared/minigames/crate-craze.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Shot } from "../minigame/minigame-camera.ts";

export const fieldOfView = 30;
const slope = Math.tan(MathUtils.degToRad(fieldOfView / 2));
const aspect = 16 / 9;

/** Nothing important is above or below these shares of the picture. */
const safe = { top: 0.09, bottom: 0.84 };
/** From the top of a tower to the name of whoever hangs above it. */
const headroom = 3.5;
/** Whoever stands in the front row looks the largest. */
const frontZ = crateCraze.siteDepth;
/** Even without a tower, nobody wants to look into the pores of an onion. */
const smallestHeight = 5.4;
/** So much of the lowest tower stays visible below its figure. */
const visibleTower = 1.3;

/**
 * Before it starts, from close to the ground. The explanation covers the upper
 * left, where nothing but ropes hang.
 */
export function frameStart(halfWidth: number): Shot {
  const height = Math.max(smallestHeight, (2 * halfWidth) / aspect);
  const distance = height / 2 / slope;
  const middle = (safe.bottom - 0.5) * height;
  // Two of them have more room than they need, and it is on the right.
  const aside = Math.min(1.2, (height * aspect) / 2 - halfWidth);
  return {
    position: [1.6 - aside, 0.35 * middle, frontZ + distance],
    target: [0.15 - aside, middle, frontZ],
  };
}

/** Whoever won, right of the ranking and on top of what is left of the tower. */
export function frameWinner({ x, y, z }: Pawn): Shot {
  return {
    position: [x - 0.9, y + 0.35, z + 9.4],
    target: [x - 1.55, y + 0.45, z],
  };
}

/** Shows everybody, from the lowest feet to the highest head. */
export function frameTowers(tops: readonly number[], halfWidth: number): Shot {
  const lowest = Math.max(-0.5, Math.min(...tops) - visibleTower);
  const highest = Math.max(...tops) + headroom;
  const height = Math.max(
    smallestHeight,
    (highest - lowest) / (safe.bottom - safe.top),
    (2 * halfWidth) / aspect,
  );
  const middle = lowest + (safe.bottom - 0.5) * height;
  const distance = height / 2 / slope;
  return {
    position: [0, middle + distance * 0.1, frontZ + distance],
    target: [0, middle, frontZ],
  };
}
