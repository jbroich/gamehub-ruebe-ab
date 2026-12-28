import { createForemanRules } from "../../shared/minigames/foreman.ts";
import { createForemanBot } from "./foreman-bot.ts";
import type { Minigame } from "./minigame.ts";

export const foreman: Minigame = {
  id: "foreman",
  kind: "UNEVEN_TEAMS",
  // A session has no other numbers. One against four is no fair game anyway,
  // however much the one has in store.
  figureCounts: [4, 6],
  create(start) {
    const rules = createForemanRules(start);
    return {
      rules,
      createBot: (options) => createForemanBot(rules.shift, options),
    };
  },
};
