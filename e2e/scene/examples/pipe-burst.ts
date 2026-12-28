import { press } from "../../../src/client/minigames/pipe-burst/demo.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** How far everybody goes back for a run-up, and how often, in steps. */
const habits = [
  { runUp: 2.2, cycle: 44, delay: 10 },
  { runUp: 1.7, cycle: 57, delay: 34 },
  { runUp: 1.9, cycle: 50, delay: 27 },
  { runUp: 1.4, cycle: 63, delay: 3 },
  { runUp: 2.1, cycle: 47, delay: 19 },
  { runUp: 1.6, cycle: 53, delay: 41 },
];

export const pipeBurst: Example = {
  // One has just rammed the pipe, and the others fly back.
  referenceStep: 595,
  seed: 0,
  figureCount: 4,
  characters: [2, 0, 3, 5],
  own: 0,
  createRandom,

  steer: () => (pawns, step) =>
    pawns.map((_, position) => {
      const { runUp, cycle, delay } = habits[position] ?? habits[0]!;
      const isBack = (step + delay) % cycle < 13;
      return press(pawns, position, isBack ? runUp : 0);
    }),
};
