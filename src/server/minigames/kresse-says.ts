import { createKresseSaysRules } from "../../shared/minigames/kresse-says.ts";
import { createKresseSaysBot } from "./kresse-says-bot.ts";
import type { Minigame } from "./minigame.ts";

export const kresseSays: Minigame = {
  id: "kresse-says",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createKresseSaysRules(start);
    return {
      rules,
      createBot: (options) => createKresseSaysBot(() => rules.details, options),
    };
  },
};
