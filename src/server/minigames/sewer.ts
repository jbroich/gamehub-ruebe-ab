import { createSewerRules } from "../../shared/minigames/sewer.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";
import { createSewerBot } from "./sewer-bot.ts";

export const sewer: Minigame = {
  id: "sewer",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createSewerRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(createSewerBot(rules.canal, options), options),
    };
  },
};
