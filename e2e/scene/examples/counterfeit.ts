import type { CounterfeitSecrets } from "../../../src/shared/minigames/counterfeit.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** How long everybody looks at a note, by position. */
const slowness = [31, 34, 40, 27, 37, 33];
/** Every so many notes, somebody is wrong, by position. */
const mistakes = [6, 9, 5, 4, 7, 8];

export const counterfeit: Example = {
  // The own note has its monocle on the wrong side, and all others were wrong.
  referenceStep: 572,
  seed: 4,
  figureCount: 4,
  own: 1,
  createRandom,

  steer: (game) => (pawns, step) =>
    pawns.map((_, position) => {
      const { note } = game.privateDetailsFor?.(position) as CounterfeitSecrets;
      const looksAt = slowness[position] ?? 30;
      if (!note || step !== note.shownAt + looksAt) return idle;
      const isFake = note.flaw !== undefined;
      const isMistake = (note.number + 1) % (mistakes[position] ?? 9) === 0;
      return { ...idle, x: isFake === isMistake ? 1 : -1 };
    }),
};
