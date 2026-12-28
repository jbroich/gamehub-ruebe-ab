import type { MarketBellDetails } from "../../../src/shared/minigames/market-bell.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

export const marketBell: Example = {
  // The bell rings, the second blow lands, and the second bulb lights up.
  referenceStep: 117,
  seed: 3,
  figureCount: 2,
  characters: [4, 1],
  own: 0,
  createRandom,

  /** Both only strike when the bell rings, but the first one is faster. */
  steer: (rules) => (_, step) => {
    const { log } = rules.details as MarketBellDetails;
    const latest = log.at(-1);
    const signal = latest && "signal" in latest ? latest : undefined;
    const age = signal ? step - signal.step : -1;
    return [
      { ...idle, jump: signal?.signal === "BELL" && age === 9 },
      { ...idle, jump: signal?.signal === "BELL" && age === 12 },
    ];
  },
};
