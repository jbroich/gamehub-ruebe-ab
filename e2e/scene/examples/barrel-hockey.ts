import {
  axleOf,
  readBarrel,
} from "../../../src/shared/minigames/barrel-hockey.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

interface Place {
  readonly x: number;
  readonly z: number;
}

export const barrelHockey: Example = {
  // The barrel rolls towards the right goal, over somebody who was in the way.
  referenceStep: 82,
  seed: 1,
  figureCount: 4,
  characters: [1, 4, 0, 3],
  own: 0,
  // Every barrel comes down crosswise.
  createRandom: () => () => 0.02,

  steer: () => (pawns, step) => {
    const barrel = readBarrel(pawns);
    const axle = axleOf(barrel);
    const [kicker, second, keeper, last] = pawns;
    if (!kicker || !second || !keeper || !last) return [];
    const isCrosswise = Math.abs(axle.x) < 0.5;
    const isReady = step > 60 && isCrosswise;
    return [
      isReady
        ? { ...idle, x: 1, shove: step === 64 }
        : walkTo(kicker, { x: -1.35, z: 0.15 }),
      walkTo(second, { x: -2.6, z: 1.9 }),
      walkTo(keeper, step < 76 ? { x: 2.1, z: 0.1 } : keeper),
      walkTo(last, { x: 4.9, z: -1 }),
    ];
  },
};

function walkTo({ x, z }: Pawn, goal: Place): Input {
  const way = { x: goal.x - x, z: goal.z - z };
  const distance = Math.hypot(way.x, way.z);
  if (distance < 0.12) return idle;
  const pace = Math.min(1, distance / 0.4) / distance;
  return { ...idle, x: way.x * pace, z: way.z * pace };
}
