import { createNightWatchmanRules } from "../../shared/minigames/night-watchman.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";
import { createNightWatchmanBot } from "./night-watchman-bot.ts";

export const nightWatchman: Minigame = {
  id: "night-watchman",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createNightWatchmanRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(
          createNightWatchmanBot(() => rules.details, options),
          options,
        ),
    };
  },
};
