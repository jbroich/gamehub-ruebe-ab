import { createLoadingRampRules } from "../../shared/minigames/loading-ramp.ts";
import { createLoadingRampBot } from "./loading-ramp-bot.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";

export const loadingRamp: Minigame = {
  id: "loading-ramp",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createLoadingRampRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(createLoadingRampBot(rules.ramp, options), options),
    };
  },
};
