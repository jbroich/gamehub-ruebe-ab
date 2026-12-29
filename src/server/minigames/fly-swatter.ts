import { createFlySwatterRules } from "../../shared/minigames/fly-swatter.ts";
import { createFlySwatterBot } from "./fly-swatter-bot.ts";
import type { Minigame } from "./minigame.ts";

export const flySwatter: Minigame = {
  id: "fly-swatter",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createFlySwatterRules(start);
    return {
      rules,
      createBot: (options) => createFlySwatterBot(rules.cake, options),
    };
  },
};
