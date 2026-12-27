import type { Vector3 } from "three";
import type { Figure } from "./figure.ts";

/** On the pad, before the feet leave it */
const duckSeconds = 0.12;
/** Compared to a straight line, for the shortest way between two pads */
const lowestPeak = 0.45;
const shortestAirSeconds = 0.3;
const airSecondsPerMeter = 0.06;

function airSecondsBetween(from: Vector3, to: Vector3): number {
  return shortestAirSeconds + airSecondsPerMeter * from.distanceTo(to);
}

/** How long a hop takes from one pad to the next one, in seconds. */
export function hopSecondsBetween(from: Vector3, to: Vector3): number {
  return duckSeconds + airSecondsBetween(from, to);
}

/**
 * Moves a figure that hops from one pad to another. Call it before every frame.
 * Whoever walks several pads starts the next hop once this one is over, the
 * landing then turns into the next take-off.
 * @param seconds Since the hop began
 * @returns whether the figure has arrived.
 */
export function hop(
  figure: Figure,
  from: Vector3,
  to: Vector3,
  seconds: number,
): boolean {
  const airSeconds = airSecondsBetween(from, to);
  const share = Math.min(1, Math.max(0, (seconds - duckSeconds) / airSeconds));
  const { position } = figure;
  position.lerpVectors(from, to, share);
  const climb = Math.abs(to.y - from.y);
  position.y += 4 * (lowestPeak + climb * 0.35) * share * (1 - share);
  if (from.x !== to.x || from.z !== to.z) {
    figure.heading = Math.atan2(to.x - from.x, to.z - from.z);
  }
  figure.airSeconds = airSeconds;
  const hasArrived = share === 1;
  if (hasArrived) figure.perform("STAND");
  else figure.perform("JUMP", seconds - duckSeconds);
  figure.speed = 0;
  return hasArrived;
}
