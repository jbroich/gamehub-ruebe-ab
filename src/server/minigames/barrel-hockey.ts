import { createBarrelHockeyRules } from "../../shared/minigames/barrel-hockey.ts";
import { createBarrelHockeyBot } from "./barrel-hockey-bot.ts";
import type { Minigame } from "./minigame.ts";

export const barrelHockey: Minigame = {
  id: "barrel-hockey",
  kind: "EVEN_TEAMS",
  figureCounts: [4, 6],
  create(start) {
    const rules = createBarrelHockeyRules(start);
    return {
      rules,
      createBot: (options) => createBarrelHockeyBot(rules.rink, options),
    };
  },
};
