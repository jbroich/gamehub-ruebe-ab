import type { CranePullDetails } from "../../shared/minigames/crane-pull.ts";
import { idle } from "../../shared/movement.ts";
import type { Random } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How far a pull usually is from the blow. */
  spread: number;
  /** How often it dreams and does not pull at all. */
  distraction: number;
  /** How often it pulls although the hammer is stuck. */
  haste: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { spread: 2.6, distraction: 0.1, haste: 0.35 },
  AVERAGE: { spread: 2, distraction: 0.06, haste: 0.22 },
  STRONG: { spread: 1.4, distraction: 0.03, haste: 0.12 },
};

/** Plays Kranziehen. Knows nothing but what every page has been told. */
export function createCranePullBot(
  readDetails: () => CranePullDetails,
  { strength, random }: BotOptions,
): Autopilot {
  const { spread, distraction, haste } = weaknesses[strength];
  /** Some rather come early and some rather late, and they stay like that. */
  const habit = drawAround(random) * spread * 0.4;
  let known = -1;
  let pullsAt = Infinity;

  return (_, step) => {
    const next = readDetails().beats.at(-1);
    if (next && next.at !== known) {
      known = next.at;
      const isPulling = random() < (next.isStuck ? haste : 1 - distraction);
      // Never before it has been announced.
      const wish = next.at + habit + drawAround(random) * spread;
      if (isPulling && pullsAt === Infinity) pullsAt = Math.max(step + 1, wish);
    }
    if (step < pullsAt) return idle;
    // Between two steps, like the key of a person.
    const seenStep = pullsAt;
    pullsAt = Infinity;
    return { ...idle, jump: true, seenStep };
  };
}

/** Mostly close to 0, and rarely further away than 2. */
function drawAround(random: Random): number {
  return (random() + random() + random() + random() - 2) * 1.73;
}
