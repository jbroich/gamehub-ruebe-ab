import { createCrosscutRules } from "../../shared/minigames/crosscut.ts";
import { createCrosscutBot } from "./crosscut-bot.ts";
import type { Minigame } from "./minigame.ts";

/** Two at one saw, and a pumpkin in between that does not want to. */
export const crosscut: Minigame = {
  id: "crosscut",
  kind: "EVEN_TEAMS",
  figureCounts: [4, 6],
  create(start) {
    const { figureCount } = start;
    return {
      rules: createCrosscutRules(start),
      createBot: (options) => createCrosscutBot({ ...options, figureCount }),
    };
  },
};
