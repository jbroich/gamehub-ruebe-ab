import { createRatRaceRules } from "../../shared/minigames/rat-race.ts";
import type { Minigame } from "./minigame.ts";
import { createRatRaceBot } from "./rat-race-bot.ts";

export const ratRace: Minigame = {
  id: "rat-race",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createRatRaceRules(start);
    return {
      rules,
      createBot: (options) => createRatRaceBot(rules.yard, options),
    };
  },
};
