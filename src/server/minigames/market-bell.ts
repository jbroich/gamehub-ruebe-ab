import { createMarketBellRules } from "../../shared/minigames/market-bell.ts";
import { createMarketBellBot } from "./market-bell-bot.ts";
import type { Minigame } from "./minigame.ts";

export const marketBell: Minigame = {
  id: "market-bell",
  kind: "DUEL",
  figureCounts: [2],
  create(start) {
    const rules = createMarketBellRules(start);
    return {
      rules,
      createBot: (options) => createMarketBellBot(() => rules.details, options),
    };
  },
};
