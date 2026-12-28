import { createWreckingBallRules } from "../../shared/minigames/wrecking-ball.ts";
import { shoveLikePeople } from "./bot-shove.ts";
import type { Minigame } from "./minigame.ts";
import { createWreckingBallBot } from "./wrecking-ball-bot.ts";

export const wreckingBall: Minigame = {
  id: "wrecking-ball",
  kind: "EVERYONE",
  figureCounts: [2, 3, 4, 5, 6],
  create(start) {
    const rules = createWreckingBallRules(start);
    return {
      rules,
      createBot: (options) =>
        shoveLikePeople(createWreckingBallBot(rules.ball, options), options),
    };
  },
};
