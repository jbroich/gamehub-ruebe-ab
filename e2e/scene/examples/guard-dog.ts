import type { Spot } from "../../../src/shared/minigames/leash.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** Where somebody goes, from which step on. */
type Plan = readonly (readonly [step: number, goal: Spot])[];

const plans: readonly Plan[] = [
  // The dog runs around the hydrant, which is a mistake, and then it bites.
  [
    [20, { x: -1.6, z: 1.2 }],
    [90, { x: 1.4, z: 1.5 }],
    [140, { x: 1.35, z: 0.55 }],
  ],
  [
    [0, { x: -3.7, z: 0.2 }],
    [173, { x: -5.1, z: 2.1 }],
  ],
  [[0, { x: 2.75, z: 0.85 }]],
  [[0, { x: 3.75, z: -0.2 }]],
];
/** In this step, the dog snaps. */
const biteStep = 176;

export const guardDog: Example = {
  // Locke gets bitten, Zunder drags his loot to the barrow, and Splitter pulls.
  referenceStep: 181,
  seed: 4,
  figureCount: 4,
  characters: [0, 1, 4, 3],
  own: 1,
  createRandom,

  steer: () => (pawns, step) =>
    pawns.map((pawn, position) => {
      const plan = plans[position] ?? [];
      const goal = plan.findLast(([from]) => from <= step)?.[1];
      const input = goal ? walkTo(pawn, goal) : idle;
      if (position > 0 || step < biteStep - 3) return input;
      return { ...idle, x: 0.4, z: 0.05, shove: step === biteStep };
    }),
};

function walkTo({ x, z }: Pawn, goal: Spot): Input {
  const way = { x: goal.x - x, z: goal.z - z };
  const distance = Math.hypot(way.x, way.z);
  if (distance < 0.15) return idle;
  const pace = Math.min(1, distance / 0.4) / distance;
  return { ...idle, x: way.x * pace, z: way.z * pace };
}
