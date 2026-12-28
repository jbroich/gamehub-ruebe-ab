import { createPalletSumoRules } from "../../shared/minigames/pallet-sumo.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";
import { createPalletSumoBot } from "./pallet-sumo-bot.ts";

export const palletSumo: Minigame = {
  id: "pallet-sumo",
  kind: "DUEL",
  figureCounts: [2],
  create(start) {
    const rules = createPalletSumoRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(createPalletSumoBot(rules.pallet, options), options),
    };
  },
};
