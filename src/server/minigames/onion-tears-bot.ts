import type { OnionTearsDetails } from "../../shared/minigames/onion-tears.ts";
import { idle } from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What kind of nerves somebody has. */
interface Nerves {
  /** So many steps before the knife, somebody wants to close their eyes, */
  readonly margin: number;
  /** and so far off that may be. */
  readonly error: number;
  /** How often somebody notices that the other one has already given up. */
  readonly attention: number;
}

const nerves: Record<BotStrength, Nerves> = {
  WEAK: { margin: 8, error: 17, attention: 0.3 },
  AVERAGE: { margin: 5.5, error: 13, attention: 0.55 },
  STRONG: { margin: 4, error: 9, attention: 0.85 },
};

/** Whoever sees something still has to do something about it. */
const reactionSteps = { shortest: 9, longest: 14 };

/**
 * Closes its eyes as late as it dares, which is not always early enough. If the
 * other one closes them first, there is nothing left to win by waiting.
 */
export function createOnionTearsBot(
  readDetails: () => OnionTearsDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { margin, error, attention } = nerves[strength];
  const rival = position === 0 ? 1 : 0;
  /** The slice it has made up its mind about. */
  let slice = -1;
  let closesAt = Infinity;
  let isAttentive = false;
  let reaction = 0;

  return (_, step) => {
    const { cut, closedAt, log } = readDetails();
    if (slice !== log.length) {
      slice = log.length;
      // The sum of two numbers is rarely far off.
      const off = error * (random() + random() - 1);
      closesAt = Math.round(cut.cutAt - margin + off);
      isAttentive = random() < attention;
      const { shortest, longest } = reactionSteps;
      reaction = drawInteger(random, shortest, longest);
    }
    if (step < cut.opensAt || closedAt[rival === 0 ? 1 : 0] >= 0) return idle;
    const seenAt = closedAt[rival];
    const isSafe = isAttentive && seenAt >= 0 && step >= seenAt + reaction;
    return { ...idle, jump: step >= closesAt || isSafe };
  };
}
