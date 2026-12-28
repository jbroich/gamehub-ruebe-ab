import {
  nightWatchman,
  type Place,
} from "../../../shared/minigames/night-watchman.ts";
import type { Obstacle } from "../../../shared/movement.ts";

/** Where the light ends that nothing stops. */
export interface Room {
  readonly left: number;
  readonly back: number;
  readonly front: number;
}

/** Closer to a corner than this, a ray passes it. In radians. */
const hair = 0.0004;

/**
 * Where the light of the torch ends, from one edge of its cone to the other. The
 * same crates that hide somebody in the rules cut the shadows out of it.
 */
export function traceLight(
  beam: number,
  cover: readonly Obstacle[],
  room: Room,
): Place[] {
  const { chair, beamHalfAngle } = nightWatchman;
  const [first, last] = [beam - beamHalfAngle, beam + beamHalfAngle];
  const corners = [
    ...[room.back, room.front].map((z) => ({ x: room.left, z })),
    ...cover.flatMap(({ x, z, halfWidth, halfDepth }) =>
      [-1, 1].flatMap((right) =>
        [-1, 1].map((down) => ({
          x: x + right * halfWidth,
          z: z + down * halfDepth,
        })),
      ),
    ),
  ];
  const angles = corners
    .map(({ x, z }) => Math.atan2(z - chair.z, chair.x - x))
    .flatMap((angle) => [angle - hair, angle, angle + hair])
    .filter((angle) => angle > first && angle < last);
  return [first, ...angles, last]
    .toSorted((one, other) => one - other)
    .map((angle) => {
      const direction = { x: -Math.cos(angle), z: Math.sin(angle) };
      const lengths = [
        (room.left - chair.x) / direction.x,
        direction.z < 0
          ? (room.back - chair.z) / direction.z
          : direction.z > 0
            ? (room.front - chair.z) / direction.z
            : Infinity,
        ...cover.map((obstacle) => findHit(obstacle, chair, direction)),
      ];
      const length = Math.min(...lengths);
      return {
        x: chair.x + direction.x * length,
        z: chair.z + direction.z * length,
      };
    });
}

/** How far a ray gets until it hits a box. */
function findHit(
  { x, z, halfWidth, halfDepth }: Obstacle,
  from: Place,
  direction: Place,
): number {
  let [enter, leave] = [0, Infinity];
  for (const [start, way, middle, half] of [
    [from.x, direction.x, x, halfWidth],
    [from.z, direction.z, z, halfDepth],
  ] as const) {
    if (way === 0) {
      if (Math.abs(start - middle) > half) return Infinity;
      continue;
    }
    const first = (middle - half - start) / way;
    const second = (middle + half - start) / way;
    enter = Math.max(enter, Math.min(first, second));
    leave = Math.min(leave, Math.max(first, second));
  }
  return enter < leave ? enter : Infinity;
}
