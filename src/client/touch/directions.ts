import type { Press } from "../minigames/frame/demo-play.ts";

/** Whichever key does it on a keyboard, so that the games notice no difference. */
export const codes: Readonly<Record<Press, string>> = {
  UP: "KeyW",
  LEFT: "KeyA",
  DOWN: "KeyS",
  RIGHT: "KeyD",
  JUMP: "Space",
  SHOVE: "KeyJ",
};

/** A resting thumb never lies still. As a share of the radius of the stick. */
const restingZone = 0.28;
/** How much of a direction it takes until it counts: every 45 degrees one. */
const leastShare = Math.sin(Math.PI / 8);

/**
 * Where a thumb wants to go.
 * @param x To the right, as a share of the radius of the stick
 * @param y Down
 */
export function findDirections(
  x: number,
  y: number,
  isStraight = false,
): Press[] {
  const distance = Math.hypot(x, y);
  if (distance < restingZone) return [];
  const sideways: Press = x < 0 ? "LEFT" : "RIGHT";
  const upright: Press = y < 0 ? "UP" : "DOWN";
  if (isStraight) return [Math.abs(x) > Math.abs(y) ? sideways : upright];
  return [
    ...(Math.abs(x) > leastShare * distance ? [sideways] : []),
    ...(Math.abs(y) > leastShare * distance ? [upright] : []),
  ];
}
