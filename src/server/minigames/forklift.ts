import { createForkliftRules } from "../../shared/minigames/forklift.ts";
import type { Minigame } from "./minigame.ts";
import { createForkliftBot } from "./forklift-bot.ts";

export const forklift: Minigame = {
  id: "forklift",
  kind: "EVEN_TEAMS",
  figureCounts: [4, 6],
  create(start) {
    const rules = createForkliftRules(start);
    return {
      rules,
      createBot: (options) => createForkliftBot(rules.yard, options),
    };
  },
};
