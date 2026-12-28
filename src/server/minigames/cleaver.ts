import { createCleaverRules } from "../../shared/minigames/cleaver.ts";
import { createCleaverBot } from "./cleaver-bot.ts";
import type { Minigame } from "./minigame.ts";

export const cleaver: Minigame = {
  id: "cleaver",
  kind: "UNEVEN_TEAMS",
  // A session has no other numbers.
  figureCounts: [4, 6],
  create(start) {
    const rules = createCleaverRules(start);
    return {
      rules,
      createBot: (options) => createCleaverBot(rules.board, options),
    };
  },
};
