import { createBulkyWasteRules } from "../../shared/minigames/bulky-waste.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import { createBulkyWasteBot } from "./bulky-waste-bot.ts";
import type { Minigame } from "./minigame.ts";

export const bulkyWaste: Minigame = {
  id: "bulky-waste",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createBulkyWasteRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(
          createBulkyWasteBot(() => rules.details, options),
          options,
        ),
    };
  },
};
