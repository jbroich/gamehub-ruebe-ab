import { createWobblyStackRules } from "../../shared/minigames/wobbly-stack.ts";
import type { Minigame } from "./minigame.ts";
import { createWobblyStackBot } from "./wobbly-stack-bot.ts";

export const wobblyStack: Minigame = {
  id: "wobbly-stack",
  kind: "DUEL",
  figureCounts: [2],
  create(start) {
    const rules = createWobblyStackRules(start);
    return {
      rules,
      createBot: (options) => createWobblyStackBot(rules.course, options),
    };
  },
};
