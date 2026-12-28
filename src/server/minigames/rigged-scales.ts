import { createRiggedScalesRules } from "../../shared/minigames/rigged-scales.ts";
import type { Minigame } from "./minigame.ts";
import { createRiggedScalesBot } from "./rigged-scales-bot.ts";

export const riggedScales: Minigame = {
  id: "rigged-scales",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createRiggedScalesRules(start);
    return {
      rules,
      createBot: (options) =>
        createRiggedScalesBot(() => rules.details, options),
    };
  },
};
