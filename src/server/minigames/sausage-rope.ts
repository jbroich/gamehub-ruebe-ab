import { createSausageRopeRules } from "../../shared/minigames/sausage-rope.ts";
import type { Minigame } from "./minigame.ts";
import { createSausageRopeBot } from "./sausage-rope-bot.ts";

export const sausageRope: Minigame = {
  id: "sausage-rope",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createSausageRopeRules(start);
    return {
      rules,
      createBot: (options) => createSausageRopeBot(rules.row, options),
    };
  },
};
