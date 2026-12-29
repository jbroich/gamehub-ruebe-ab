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
export const grabMs = 520;
/** Then every single bundle leaves one pocket and goes into the other. */
const handoverDelayMs = 170;
const handoverFlightMs = 640;
const mostHandedOver = 5;

/** How cash gets from one place to another */
export interface CashFlight {
  readonly count: number;
  readonly startsAt: number;
  /** Between two bundles */
  readonly delay: number;
  /** How long each of them is on its way */
  readonly duration: number;
}

export function planCashFlight(
  amount: number,
  isHandedOver: boolean,
): CashFlight {
  if (isHandedOver) {
    return {
      count: Math.min(mostHandedOver, amount),
      startsAt: grabMs,
      delay: handoverDelayMs,
      duration: handoverFlightMs,
    };
  }
  const count = countBundles(amount);
  return {
    count,
    startsAt: 0,
    delay: cashDelayMs,
    duration: cashFlightMs + count * cashFlightPerBundleMs,
  };
}

/** Shares of the whole trap. From `turn` on, the figure is somewhere else. */
export const trapTimes = {
  turn: 0.62,
  /** The forklift drops its load, as a share of what is left. */
  dropped: 0.55,
  /** The same for whoever is spat out by a pad. */
  spatOut: 0.8,
} as const;
