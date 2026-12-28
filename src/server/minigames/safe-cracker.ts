import { createSafeCrackerRules } from "../../shared/minigames/safe-cracker.ts";
import type { Minigame } from "./minigame.ts";
import { observeFrom } from "./observation.ts";
import { createSafeCrackerBot } from "./safe-cracker-bot.ts";

export const safeCracker: Minigame = {
  id: "safe-cracker",
  kind: "DUEL",
  figureCounts: [2],
  create(start) {
    const rules = createSafeCrackerRules(start);
    return {
      rules,
      createBot: (options) =>
        createSafeCrackerBot(observeFrom(rules, options.position), options),
    };
  },
};
