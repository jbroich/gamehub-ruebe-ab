import { createSmugglerBoatRules } from "../../shared/minigames/smuggler-boat.ts";
import type { Minigame } from "./minigame.ts";
import { createSmugglerBoatBot } from "./smuggler-boat-bot.ts";

export const smugglerBoat: Minigame = {
  id: "smuggler-boat",
  kind: "EVEN_TEAMS",
  figureCounts: [4, 6],
  create(start) {
    const rules = createSmugglerBoatRules(start);
    return {
      rules,
      createBot: (options) => createSmugglerBoatBot(rules.canal, options),
    };
  },
};
