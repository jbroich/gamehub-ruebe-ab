// When something happens in the scene of the board. The sounds follow the same
// numbers, so that everybody hears it in the moment in which they see it.

/** From the air to the ground, with everything the dice still bounce */
export const throwMs = 640;
/** The second one lands a little later. */
export const secondThrowMs = 90;
/** How many half waves the way of a thrown die has. */
export const throwBounces = 2.5;

/** From the sky into the pad */
export const flagDropMs = 260;
/** A flag that has to go flies away before the next one lands. */
export const flagRemovalMs = 420;

/** A padlock comes down like a flag, and flies away once it is broken. */
export const lockDropMs = 260;
export const lockRemovalMs = 400;
/** Until the crowbar hits */
export const crowbarBlowMs = 280;
/** The bucket is empty by then, as a share of the whole event. */
export const glueFlightShare = 0.5;

/** How long a bundle of cash is on its way, and how much more for every one. */
export const cashFlightMs = 620;
export const cashFlightPerBundleMs = 20;
/** Between two bundles */
export const cashDelayMs = 130;
const cashPerBundle = 3.5;

export function countBundles(amount: number): number {
  return Math.ceil(amount / cashPerBundle);
}

/** Shares of the whole trap. From `turn` on, the figure is somewhere else. */
export const trapTimes = {
  turn: 0.62,
  /** The forklift drops its load, as a share of what is left. */
  dropped: 0.55,
  /** The same for whoever is spat out by a pad. */
  spatOut: 0.8,
} as const;
