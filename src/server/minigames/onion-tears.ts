import { createOnionTearsRules } from "../../shared/minigames/onion-tears.ts";
import type { Minigame } from "./minigame.ts";
import { observeFrom } from "./observation.ts";
import { createOnionTearsBot } from "./onion-tears-bot.ts";

export const onionTears: Minigame = {
  id: "onion-tears",
  kind: "DUEL",
  figureCounts: [2],
  create(start) {
    const rules = createOnionTearsRules(start);
    return {
      rules,
      createBot: (options) =>
        createOnionTearsBot(observeFrom(rules, options.position), options),
    };
  },
};
