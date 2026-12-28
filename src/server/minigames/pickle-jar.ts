import { createPickleJarRules } from "../../shared/minigames/pickle-jar.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";
import { createPickleJarBot } from "./pickle-jar-bot.ts";

export const pickleJar: Minigame = {
  id: "pickle-jar",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createPickleJarRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(createPickleJarBot(rules.jar, options), options),
    };
  },
};
