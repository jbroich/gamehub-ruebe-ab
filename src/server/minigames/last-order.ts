import { createLastOrderRules } from "../../shared/minigames/last-order.ts";
import { createLastOrderBot } from "./last-order-bot.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";

export const lastOrder: Minigame = {
  id: "last-order",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createLastOrderRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(
          createLastOrderBot(() => rules.details, options),
          options,
        ),
    };
  },
};
