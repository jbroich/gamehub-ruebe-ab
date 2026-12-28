import type { MarketBellDetails } from "../../shared/minigames/market-bell.ts";
import { idle } from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How long it usually takes to tell the bell from everything else. */
  reaction: number;
  /** Nobody is equally awake all the time. */
  spread: number;
  /** How often it falls for a false signal. */
  gullibility: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { reaction: 12.4, spread: 4, gullibility: 0.24 },
  AVERAGE: { reaction: 11.4, spread: 4, gullibility: 0.16 },
  STRONG: { reaction: 10.4, spread: 3.6, gullibility: 0.1 },
};

/** Plays Marktglocke. Knows nothing but what every page has been told. */
export function createMarketBellBot(
  readDetails: () => MarketBellDetails,
  { strength, random }: BotOptions,
): Autopilot {
  const { reaction, spread, gullibility } = weaknesses[strength];
  let heard = 0;
  /** When it will strike, unless something else happens before. */
  let strikesAt = Infinity;

  return (_, step) => {
    const { log } = readDetails();
    for (const event of log.slice(heard)) {
      // Whoever joins late does not react to what is long over.
      if (!("signal" in event) || event.step < step - reaction) {
        strikesAt = Infinity;
        continue;
      }
      const isConvinced = event.signal === "BELL" || random() < gullibility;
      const mood = random() + random() - 1;
      if (isConvinced) strikesAt = event.step + reaction + spread * mood;
    }
    heard = log.length;
    if (step < strikesAt) return idle;
    // Between two steps, like the key of a person.
    const seenStep = strikesAt;
    strikesAt = Infinity;
    return { ...idle, jump: true, seenStep };
  };
}
