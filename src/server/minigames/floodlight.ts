import { createFloodlightRules } from "../../shared/minigames/floodlight.ts";
import { createFloodlightBot } from "./floodlight-bot.ts";
import type { Minigame } from "./minigame.ts";

/** Lights against thieves, and always one light too few. */
export const floodlight: Minigame = {
  id: "floodlight",
  kind: "UNEVEN_TEAMS",
  figureCounts: [4, 6],
  create(start) {
    const rules = createFloodlightRules(start);
    return {
      rules,
      createBot: (options) => createFloodlightBot(() => rules.details, options),
    };
  },
};
