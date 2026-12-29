import { createAlleyPaintersRules } from "../../shared/minigames/alley-painters.ts";
import { createAlleyPaintersBot } from "./alley-painters-bot.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";

export const alleyPainters: Minigame = {
  id: "alley-painters",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createAlleyPaintersRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(createAlleyPaintersBot(rules.floor, options), options),
    };
  },
};
