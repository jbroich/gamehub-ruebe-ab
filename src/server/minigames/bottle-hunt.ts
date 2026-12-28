import { createBottleHuntRules } from "../../shared/minigames/bottle-hunt.ts";
import { createBottleHuntBot } from "./bottle-hunt-bot.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";

export const bottleHunt: Minigame = {
  id: "bottle-hunt",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createBottleHuntRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(createBottleHuntBot(rules, options), options),
    };
  },
};
