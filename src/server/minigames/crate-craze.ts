import { createCrateCrazeRules } from "../../shared/minigames/crate-craze.ts";
import { createCrateCrazeBot } from "./crate-craze-bot.ts";
import type { Minigame } from "./minigame.ts";

export const crateCraze: Minigame = {
  id: "crate-craze",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createCrateCrazeRules(start);
    return {
      rules,
      createBot: (options) => createCrateCrazeBot(rules.yard, options),
    };
  },
};
