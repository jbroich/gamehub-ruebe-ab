import { createPotatoCannonRules } from "../../shared/minigames/potato-cannon.ts";
import type { Minigame } from "./minigame.ts";
import { createPotatoCannonBot } from "./potato-cannon-bot.ts";

export const potatoCannon: Minigame = {
  id: "potato-cannon",
  kind: "UNEVEN_TEAMS",
  figureCounts: [4, 6],
  create(start) {
    const rules = createPotatoCannonRules(start);
    return {
      rules,
      createBot: (options) => createPotatoCannonBot(rules.yard, options),
    };
  },
};
