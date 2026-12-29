import { createTrayRideRules } from "../../shared/minigames/tray-ride.ts";
import type { Minigame } from "./minigame.ts";
import { createTrayRideBot } from "./tray-ride-bot.ts";

export const trayRide: Minigame = {
  id: "tray-ride",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createTrayRideRules(start);
    return {
      rules,
      createBot: (options) => createTrayRideBot(rules.run, options),
    };
  },
};
