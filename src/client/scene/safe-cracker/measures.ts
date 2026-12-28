/** Lengths in meters that several parts of the scene share. */

export const wallZ = -3.4;
/** Both safes stand next to each other, their doors face the camera. */
export const safe = {
  x: 1.62,
  width: 2.7,
  height: 3,
  depth: 1.5,
  /** Where the front of the body is. The door lies in front of it. */
  frontZ: -0.35,
} as const;
export const door = { width: 2.36, height: 2.66, depth: 0.2, y: 1.5 } as const;
/** Everything on the door, seen from its middle. */
export const dialPlace = { y: -0.42, radius: 0.78 } as const;
export const gaugePlace = { x: -0.5, y: 0.8, radius: 0.37 } as const;
export const lampPlace = { x: 0.52, y: 0.8, distance: 0.36 } as const;
