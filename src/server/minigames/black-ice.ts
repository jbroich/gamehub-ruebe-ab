import { createBlackIceRules } from "../../shared/minigames/black-ice.ts";
import { createBlackIceBot } from "./black-ice-bot.ts";
import type { Minigame } from "./minigame.ts";

export const blackIce: Minigame = {
  id: "black-ice",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createBlackIceRules(start);
    return {
      rules,
      createBot: (options) => createBlackIceBot(rules.rink, options),
    };
  },
};
