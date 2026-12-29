// When something happens in the scene of the board. The sounds follow the same
// numbers, so that everybody hears it in the moment in which they see it.

/** From the sky into the pad */
export const flagDropMs = 260;
/** At the start, the camera first flies to the turf that somebody gets. */
export const turfDealtMs = 1050;
/** A flag that has to go flies away before the next one lands. */
export const flagRemovalMs = 420;

/** A watchtower grows out of the ground with every blow, and stands with the last. */
export const towerBlowsMs = [40, 220, 400] as const;

/** First, everybody sees what somebody uses, and only then what it does. */
export const itemShownMs = 1000;
/** Then the camera is where the padlock comes down like a flag. */
export const lockFallsMs = 1750;
export const lockDropMs = 260;
/** It flies away once it is broken. */
export const lockRemovalMs = 400;
/** When somebody swings the crowbar, and when it hits */
export const crowbarSwingMs = 900;
export const crowbarBlowMs = 1180;
/** When the bucket comes down, starts to tip over and is empty */
export const glueFallsMs = 1500;
export const gluePoursMs = 1850;
export const glueLandsMs = 2150;
/** When soap falls out of a pocket, and when it lies in front of the feet */
export const soapFallsMs = 900;
export const soapLandsMs = 1250;
/** Somebody is in the air on it for so long, and then lands on their back. */
export const slipMs = 620;
/** A moving van changes the flag on one turf, and then on the other one. */
export const tradeTakenMs = 1750;
export const tradeCutMs = 3150;
export const tradeGivenMs = 3750;
/** So long before the next thing happens, the camera is on its way back. */
export const cameraReturnMs = 700;

/** The pot comes down around whoever has started the stew. */
export const potDropMs = 380;

/** How long a bundle of cash is on its way, and how much more for every one. */
export const cashFlightMs = 620;
export const cashFlightPerBundleMs = 20;
/** Between two bundles */
export const cashDelayMs = 130;
const cashPerBundle = 3.5;

export function countBundles(amount: number): number {
  return Math.ceil(amount / cashPerBundle);
}

/** Close up, first everybody sees who it is about. */
export const grabMs = 450;
/** Then the camera goes from whoever pays to whoever gets it. */
export const takerShownMs = 1700;
/** The same for a turf, from the new owner to the one before */
export const ownerShownMs = 2000;
const fallsAtMs = 1950;
/** From the first to the last bundle, so that nobody waits longer for more. */
const handoverSpanMs = 800;
const longestDelayMs = 350;
const mostHandedOver = 5;

/**
 * Cash that somebody has to hand over goes up and out of the picture, bundle by
 * bundle, and comes down again at whoever gets it.
 */
export const handoverFlightMs = 550;

export interface Handover {
  readonly count: number;
  /** Between two bundles */
  readonly delay: number;
  /** When the first one goes up, and when it comes down */
  readonly leavesAt: number;
  readonly fallsAt: number;
}

export function planHandover(amount: number): Handover {
  const count = Math.min(mostHandedOver, amount);
  return {
    count,
    delay: Math.min(longestDelayMs, handoverSpanMs / Math.max(1, count - 1)),
    leavesAt: grabMs,
    fallsAt: fallsAtMs,
  };
}

/** How much of the amount is already gone, or already there. */
export function countHandedOver(
  amount: number,
  isGiving: boolean,
  ageMs: number,
): number {
  const { count, delay, leavesAt, fallsAt } = planHandover(amount);
  const first = isGiving ? leavesAt : fallsAt + handoverFlightMs;
  if (ageMs < first) return 0;
  const moved = Math.min(count, Math.floor((ageMs - first) / delay) + 1);
  return Math.round((amount * moved) / count);
}

/** Shares of the whole trap. From `turn` on, the figure is somewhere else. */
export const trapTimes = {
  turn: 0.62,
  /** The forklift drops its load, as a share of what is left. */
  dropped: 0.55,
  /** The same for whoever is spat out by a pad. */
  spatOut: 0.8,
} as const;
