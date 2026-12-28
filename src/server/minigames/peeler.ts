import { createPeelerRules } from "../../shared/minigames/peeler.ts";
import type { Minigame } from "./minigame.ts";
import { createPeelerBot } from "./peeler-bot.ts";

export const peeler: Minigame = {
  id: "peeler",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createPeelerRules(start);
    return {
      rules,
      createBot: (options) => createPeelerBot(() => rules.details, options),
    };
  },
};
