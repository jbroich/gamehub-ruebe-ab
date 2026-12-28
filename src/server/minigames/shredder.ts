import { createShredderRules } from "../../shared/minigames/shredder.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";
import { createShredderBot } from "./shredder-bot.ts";

export const shredder: Minigame = {
  id: "shredder",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createShredderRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(createShredderBot(rules.belt, options), options),
    };
  },
};
