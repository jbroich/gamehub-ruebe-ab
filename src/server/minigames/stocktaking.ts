import { createStocktakingRules } from "../../shared/minigames/stocktaking.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";
import { createStocktakingBot } from "./stocktaking-bot.ts";

export const stocktaking: Minigame = {
  id: "stocktaking",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createStocktakingRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(createStocktakingBot(rules, options), options),
    };
  },
};
