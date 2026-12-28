import { createGuardDogRules } from "../../shared/minigames/guard-dog.ts";
import { createGuardDogBot } from "./guard-dog-bot.ts";
import type { Minigame } from "./minigame.ts";

export const guardDog: Minigame = {
  id: "guard-dog",
  kind: "UNEVEN_TEAMS",
  // A session has no other numbers.
  figureCounts: [4, 6],
  create(start) {
    const rules = createGuardDogRules(start);
    return {
      rules,
      createBot: (options) => createGuardDogBot(rules.yard, options),
    };
  },
};
