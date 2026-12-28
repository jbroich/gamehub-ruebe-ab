import { createShortCircuitRules } from "../../shared/minigames/short-circuit.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";
import { createShortCircuitBot } from "./short-circuit-bot.ts";

export const shortCircuit: Minigame = {
  id: "short-circuit",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createShortCircuitRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(createShortCircuitBot(rules, options), options),
    };
  },
};
