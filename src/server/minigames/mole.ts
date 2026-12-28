import { createMoleRules } from "../../shared/minigames/mole.ts";
import { createMoleBot } from "./mole-bot.ts";
import type { Minigame } from "./minigame.ts";
import { observeFrom } from "./observation.ts";

export const mole: Minigame = {
  id: "mole",
  kind: "UNEVEN_TEAMS",
  hasSecretTeams: true,
  // Two against two could never outvote anybody.
  figureCounts: [4, 6],
  create(start) {
    const rules = createMoleRules(start);
    return {
      rules,
      createBot: (options) =>
        createMoleBot(observeFrom(rules, options.position), options),
    };
  },
};
