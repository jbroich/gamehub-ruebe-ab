import { createGetawayRules } from "../../shared/minigames/getaway.ts";
import type { Minigame } from "./minigame.ts";
import { createGetawayBot } from "./getaway-bot.ts";

export const getaway: Minigame = {
  id: "getaway",
  kind: "EVEN_TEAMS",
  figureCounts: [4, 6],
  create(start) {
    const rules = createGetawayRules(start);
    return {
      rules,
      createBot: (options) => createGetawayBot(rules.road, options),
    };
  },
};
