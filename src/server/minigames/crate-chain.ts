import { createCrateChainRules } from "../../shared/minigames/crate-chain.ts";
import { createCrateChainBot } from "./crate-chain-bot.ts";
import type { Minigame } from "./minigame.ts";

export const crateChain: Minigame = {
  id: "crate-chain",
  kind: "EVEN_TEAMS",
  figureCounts: [4, 6],
  create(start) {
    const rules = createCrateChainRules(start);
    return {
      rules,
      createBot: (options) => createCrateChainBot(rules.chains, options),
    };
  },
};
