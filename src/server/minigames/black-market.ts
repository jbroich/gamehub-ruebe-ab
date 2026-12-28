import { createBlackMarketRules } from "../../shared/minigames/black-market.ts";
import { createBlackMarketBot } from "./black-market-bot.ts";
import type { Minigame } from "./minigame.ts";
import { observeFrom } from "./observation.ts";

export const blackMarket: Minigame = {
  id: "black-market",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createBlackMarketRules(start);
    return {
      rules,
      createBot: (options) =>
        createBlackMarketBot(observeFrom(rules, options.position), options),
    };
  },
};
