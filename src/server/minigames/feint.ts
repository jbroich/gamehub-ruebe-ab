import { createFeintRules } from "../../shared/minigames/feint.ts";
import { createFeintBot } from "./feint-bot.ts";
import type { Minigame } from "./minigame.ts";
import { observeFrom } from "./observation.ts";

export const feint: Minigame = {
  id: "feint",
  kind: "DUEL",
  figureCounts: [2],
  create(start) {
    const rules = createFeintRules(start);
    return {
      rules,
      createBot: (options) =>
        createFeintBot(observeFrom(rules, options.position), options),
    };
  },
};
