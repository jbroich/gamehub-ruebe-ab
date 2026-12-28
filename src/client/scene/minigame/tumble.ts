import type { Vector3 } from "three";
import type { Figure } from "../figures/figure.ts";

/** From the feet to the middle of a body, around which everybody turns. */
const middleHeight = 0.85;

/**
 * Turns somebody head over heels around the middle of their body instead of
 * around their feet. Whoever does that has to call `stopTumbling` in the end.
 * @param middle Where the middle of the body is.
 * @param angle How far they have turned, forwards.
 */
export function tumble(
  figure: Figure,
  middle: Vector3,
  heading: number,
  angle: number,
): void {
  const ahead = Math.sin(angle) * middleHeight;
  figure.object.rotation.x = angle;
  figure.heading = heading;
  figure.position.set(
    middle.x - ahead * Math.sin(heading),
    middle.y - Math.cos(angle) * middleHeight,
    middle.z - ahead * Math.cos(heading),
  );
}

export function stopTumbling(figure: Figure): void {
  figure.object.rotation.x = 0;
}
