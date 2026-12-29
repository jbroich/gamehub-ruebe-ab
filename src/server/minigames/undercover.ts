import { createUndercoverRules } from "../../shared/minigames/undercover.ts";
import type { Minigame } from "./minigame.ts";
import { observeFrom } from "./observation.ts";
import { createUndercoverBot } from "./undercover-bot.ts";

export const undercover: Minigame = {
  id: "undercover",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createUndercoverRules(start);
    return {
      rules,
      createBot: (options) =>
        createUndercoverBot(observeFrom(rules, options.position), options),
    };
  },
};
