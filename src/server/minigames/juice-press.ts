import { createJuicePressRules } from "../../shared/minigames/juice-press.ts";
import { createJuicePressBot } from "./juice-press-bot.ts";
import type { Minigame } from "./minigame.ts";

/** Fresh every day, and nobody asks what it is made of. */
export const juicePress: Minigame = {
  id: "juice-press",
  kind: "UNEVEN_TEAMS",
  figureCounts: [4, 6],
  create(start) {
    const rules = createJuicePressRules(start);
    return {
      rules,
      createBot: (options) => createJuicePressBot(() => rules.details, options),
    };
  },
};
