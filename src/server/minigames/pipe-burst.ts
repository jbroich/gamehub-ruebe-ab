import { createPipeBurstRules } from "../../shared/minigames/pipe-burst.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";
import { createPipeBurstBot } from "./pipe-burst-bot.ts";

export const pipeBurst: Minigame = {
  id: "pipe-burst",
  kind: "EVEN_TEAMS",
  figureCounts: [4, 6],
  create(start) {
    const rules = createPipeBurstRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(createPipeBurstBot(rules, options), options),
    };
  },
};
