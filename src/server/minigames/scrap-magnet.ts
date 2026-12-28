import { createScrapMagnetRules } from "../../shared/minigames/scrap-magnet.ts";
import type { Minigame } from "./minigame.ts";
import { createScrapMagnetBot } from "./scrap-magnet-bot.ts";

export const scrapMagnet: Minigame = {
  id: "scrap-magnet",
  kind: "UNEVEN_TEAMS",
  figureCounts: [4, 6],
  create(start) {
    const rules = createScrapMagnetRules(start);
    return {
      rules,
      createBot: (options) => createScrapMagnetBot(rules.yard, options),
    };
  },
};
