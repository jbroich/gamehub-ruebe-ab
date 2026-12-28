/** Lengths in meters that several parts of the scene share. */

/** The platforms are at 0, the trucks drive down here. */
export const roadY = -1.45;
export const deckThickness = 0.32;
/** Between two platforms, so that everybody sees where one ends. */
export const seam = 0.05;
/** The cab of a truck, in front of the platform on its back. */
export const cabZ = { from: 2.78, to: 4.3 } as const;
/** Of the cab, a bit above the ramp. */
export const roofY = 0.49;
