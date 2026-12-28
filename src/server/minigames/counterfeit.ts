import { createCounterfeitRules } from "../../shared/minigames/counterfeit.ts";
import { createCounterfeitBot } from "./counterfeit-bot.ts";
import type { Minigame } from "./minigame.ts";
import { observeFrom } from "./observation.ts";

export const counterfeit: Minigame = {
  id: "counterfeit",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createCounterfeitRules(start);
    return {
      rules,
      createBot: (options) =>
        createCounterfeitBot(observeFrom(rules, options.position), options),
    };
  },
};
