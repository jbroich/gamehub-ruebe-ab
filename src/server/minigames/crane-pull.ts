import { createCranePullRules } from "../../shared/minigames/crane-pull.ts";
import { createCranePullBot } from "./crane-pull-bot.ts";
import type { Minigame } from "./minigame.ts";

export const cranePull: Minigame = {
  id: "crane-pull",
  kind: "EVEN_TEAMS",
  figureCounts: [2, 4, 6],
  create(start) {
    const rules = createCranePullRules(start);
    return {
      rules,
      createBot: (options) => createCranePullBot(() => rules.details, options),
    };
  },
};
