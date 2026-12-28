import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

interface Place {
  readonly x: number;
  readonly z: number;
}

/** In these steps, the cleaver comes down, always somewhere else. */
const blows = [12, 62, 168];
const places: readonly Place[] = [
  { x: 1.8, z: 0.4 },
  { x: -1.6, z: -0.5 },
  { x: 0.3, z: -0.35 },
];

export const cleaver: Example = {
  // Zunder is on his way home with a flag, and Splitter was not fast enough.
  referenceStep: 193,
  seed: 1,
  figureCount: 4,
  characters: [2, 1, 3, 4],
  own: 1,
  // Nothing in here depends on luck.
  createRandom: () => () => 0,

  steer: () => (pawns, step) => {
    const next = blows.findIndex((blow) => blow >= step);
    const goal = places[next] ?? { x: 0.3, z: -0.35 };
    const [leader, first, second, third] = pawns;
    if (!leader || !first || !second || !third) return [];
    return [
      { ...walkTo(leader, goal), jump: blows.includes(step) },
      cross(first, step, 82, 1.9),
      walkTo(second, step < 90 ? second : { x: 0.3, z: 0.4 }),
      cross(third, step, 112, -2.1),
    ];
  },
};

/** To the other end of the board and back, along a line. */
function cross(pawn: Pawn, step: number, from: number, z: number): Input {
  if (step < from) return idle;
  return walkTo(pawn, { x: pawn.loot ? -6 : 6, z });
}

function walkTo({ x, z }: Pawn, goal: Place): Input {
  const way = { x: goal.x - x, z: goal.z - z };
  const distance = Math.hypot(way.x, way.z);
  if (distance < 0.1) return idle;
  const pace = Math.min(1, distance / 0.4) / distance;
  return { ...idle, x: way.x * pace, z: way.z * pace };
}
