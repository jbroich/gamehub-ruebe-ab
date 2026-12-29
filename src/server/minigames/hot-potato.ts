import { createHotPotatoRules } from "../../shared/minigames/hot-potato.ts";
import { createHotPotatoBot } from "./hot-potato-bot.ts";
import type { Minigame } from "./minigame.ts";

export const hotPotato: Minigame = {
  id: "hot-potato",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createHotPotatoRules(start);
    return {
      rules,
      createBot: (options) => createHotPotatoBot(rules.yard, options),
    };
  },
};
