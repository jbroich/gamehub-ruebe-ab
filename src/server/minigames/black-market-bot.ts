import {
  blackMarket,
  type BlackMarketDetails,
  type BlackMarketPrivateDetails,
  type Good,
  goods,
  readPurses,
} from "../../shared/minigames/black-market.ts";
import { idle, stepsPerSecond } from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";
import type { Observation } from "./observation.ts";

/** How somebody deals with what they do not know. */
interface Nose {
  /** How far a guess is off, in toads. */
  readonly error: number;
  /** How much of what it sees somebody takes into account, up to 1. */
  readonly attention: number;
  /**
   * Whoever gets a crate has been more optimistic than everybody else, and is
   * therefore most likely wrong. This is how much somebody holds back because of
   * that, in toads. More rivals make that worse, but they also cost more, so it
   * is the same for any number of them.
   */
  readonly caution: number;
}

const noses: Record<BotStrength, Nose> = {
  WEAK: { error: 3.2, attention: 0.65, caution: 0.3 },
  AVERAGE: { error: 1.3, attention: 0.97, caution: 1.2 },
  STRONG: { error: 0.6, attention: 1, caution: 1.2 },
};

/** Long enough that nobody can tell a high bid from a low one by the time. */
const shortestThought = 1.7 * stepsPerSecond;
const longestThought = 3.8 * stepsPerSecond;

const averageGood =
  blackMarket.stock.reduce((sum, good) => sum + goods[good], 0) /
  blackMarket.stock.length;

/**
 * Bids for what a crate is worth on average, given the one thing it sees. What
 * the others see or bid, it never gets to know.
 */
export function createBlackMarketBot(
  observe: () => Observation<BlackMarketDetails, BlackMarketPrivateDetails>,
  { position, strength, random }: BotOptions,
): Autopilot {
  const nose = noses[strength];
  /** Which crate it has made up its mind about. */
  let crate = -1;
  let doneAt = 0;
  let wish = 0;

  function think(details: BlackMarketDetails, glimpse?: Good): void {
    const { log, opensAt, shown = [] } = details;
    crate = log.length;
    // Drawn before the bid, so that the time it takes gives nothing away.
    doneAt = opensAt + drawInteger(random, shortestThought, longestThought);
    const size = shown.length + (blackMarket.crates[crate]?.hidden ?? 0);
    // The sum of two numbers is rarely far off.
    const error = nose.error * (random() + random() - 1);
    const seen = glimpse ? [...shown, glimpse] : shown;
    const surprise = seen.reduce(
      (sum, good) => sum + goods[good] - averageGood,
      0,
    );
    const worth =
      size * averageGood + nose.attention * surprise + error - nose.caution;
    const purse = readPurses(details)[position] ?? 0;
    wish = Math.min(purse, Math.max(0, Math.round(worth)));
  }

  return (_, step) => {
    const { details, privateDetails } = observe();
    const { glimpse, bid, isDone } = privateDetails;
    if (step < details.opensAt || !details.shown || isDone) return idle;
    if (crate !== details.log.length) think(details, glimpse);
    if (step >= doneAt) return { ...idle, jump: true };
    // One press after the other, like fingers do it.
    const isPressing = step % 3 === 0 && bid !== wish;
    return isPressing ? { ...idle, x: Math.sign(wish - bid) } : idle;
  };
}
