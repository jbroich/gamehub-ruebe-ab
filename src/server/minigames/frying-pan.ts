import { createFryingPanRules } from "../../shared/minigames/frying-pan.ts";
import { createFryingPanBot } from "./frying-pan-bot.ts";
import type { Minigame } from "./minigame.ts";

export const fryingPan: Minigame = {
  id: "frying-pan",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createFryingPanRules(start);
    return {
      rules,
      createBot: (options) => createFryingPanBot(rules.pan, options),
    };
  },
};
