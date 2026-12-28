import { hasFallen, type Input, type Pawn } from "../../shared/movement.ts";

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.65;

/**
 * Turns towards whoever is closest and shoves, all with one press of the keys.
 * Nothing if nobody is in reach, or if the pawn cannot shove at the moment.
 */
export function findShoveAtNearest(
  position: number,
  pawns: readonly Pawn[],
): Input | undefined {
  const me = pawns[position];
  if (!me || me.shoveCoolDownSteps > 0 || me.staggerSteps > 0) return undefined;
  const [nearest] = pawns
    .filter((pawn, index) => index !== position && !hasFallen(pawn))
    .map(({ x, z }) => {
      const way = { x: x - me.x, z: z - me.z };
      return { ...way, distance: Math.hypot(way.x, way.z) };
    })
    .filter(({ distance }) => distance > 0 && distance <= shoveRange)
    .toSorted((one, other) => one.distance - other.distance);
  if (!nearest) return undefined;
  return {
    x: Math.round(nearest.x / nearest.distance),
    z: Math.round(nearest.z / nearest.distance),
    jump: false,
    shove: true,
  };
}
