/** One of the many ways in which something vibrates after it was hit. */
export type Mode = readonly [
  /** Compared to the lowest one. Whole numbers sound like a note. */
  ratio: number,
  volume: number,
  /** Until nobody hears it any longer. */
  seconds: number,
];

/** What something is made of, for `Studio.strike`. */
export interface Material {
  readonly modes: readonly Mode[];
  /** The short noise of the hit itself. */
  readonly impact: {
    readonly volume: number;
    readonly seconds: number;
    /** The highest part of it, in hertz. Hard things are higher. */
    readonly frequency: number;
  };
}

/** Everything the market is made of. */
export const materials = {
  /** A crate of thin boards, between 150 and 400 hertz. */
  wood: {
    modes: [
      [1, 1, 0.13],
      [1.58, 0.7, 0.1],
      [2.24, 0.5, 0.07],
      [2.92, 0.4, 0.05],
      [4.1, 0.25, 0.035],
    ],
    impact: { volume: 0.9, seconds: 0.02, frequency: 4200 },
  },
  /** An empty steel drum, between 70 and 160 hertz. */
  barrel: {
    modes: [
      [1, 1, 0.42],
      [1.51, 0.6, 0.34],
      [2.12, 0.45, 0.3],
      [2.9, 0.38, 0.24],
      [3.63, 0.25, 0.2],
      [4.71, 0.2, 0.16],
      [6.4, 0.14, 0.1],
    ],
    impact: { volume: 0.7, seconds: 0.025, frequency: 3000 },
  },
  /** Sheet metal, such as a shutter, between 200 and 500 hertz. */
  sheet: {
    modes: [
      [1, 0.6, 0.5],
      [1.34, 0.7, 0.42],
      [1.87, 0.8, 0.46],
      [2.41, 0.6, 0.36],
      [3.17, 0.6, 0.3],
      [4.33, 0.5, 0.26],
      [5.71, 0.4, 0.2],
      [7.9, 0.3, 0.14],
    ],
    impact: { volume: 1, seconds: 0.03, frequency: 7000 },
  },
  /** Iron that is too thick to rattle, between 400 and 1200 hertz. */
  iron: {
    modes: [
      [1, 1, 0.5],
      [2.76, 0.6, 0.34],
      [5.4, 0.4, 0.2],
      [8.93, 0.2, 0.1],
    ],
    impact: { volume: 0.8, seconds: 0.01, frequency: 8000 },
  },
  /** Bottles, between 900 and 2500 hertz. */
  glass: {
    modes: [
      [1, 1, 0.24],
      [2.32, 0.6, 0.16],
      [4.25, 0.35, 0.1],
      [6.63, 0.2, 0.06],
    ],
    impact: { volume: 0.5, seconds: 0.006, frequency: 12_000 },
  },
  /** Small change, between 2500 and 4500 hertz. */
  coin: {
    modes: [
      [1, 1, 0.16],
      [1.47, 0.7, 0.13],
      [2.09, 0.6, 0.1],
      [2.56, 0.4, 0.08],
    ],
    impact: { volume: 0.4, seconds: 0.004, frequency: 14_000 },
  },
  /**
   * A cast bell whose note is `pitch`, between 300 and 1500 hertz. Give it two or
   * three seconds to ring.
   */
  bell: {
    modes: [
      [0.5, 0.45, 2.6],
      [1, 0.8, 2],
      [1.183, 0.55, 1.5],
      [1.506, 0.35, 1.1],
      [2, 1, 1.4],
      [2.514, 0.3, 0.8],
      [3.011, 0.4, 0.7],
      [4.166, 0.3, 0.45],
      [5.433, 0.2, 0.3],
    ],
    impact: { volume: 0.5, seconds: 0.012, frequency: 9000 },
  },
  /** The same bell with a crack: it beats, rasps and is over soon. */
  crackedBell: {
    modes: [
      [0.5, 0.3, 0.5],
      [0.97, 0.8, 0.45],
      [1.03, 0.75, 0.4],
      [1.31, 0.6, 0.35],
      [1.93, 0.8, 0.32],
      [2.05, 0.8, 0.3],
      [2.72, 0.5, 0.22],
      [3.37, 0.5, 0.16],
      [4.61, 0.4, 0.1],
    ],
    impact: { volume: 1, seconds: 0.05, frequency: 5000 },
  },
  /** Bones, heels and knuckles, between 700 and 1800 hertz. */
  bone: {
    modes: [
      [1, 1, 0.045],
      [2.31, 0.6, 0.03],
      [3.9, 0.35, 0.02],
    ],
    impact: { volume: 0.6, seconds: 0.008, frequency: 7000 },
  },
  /** Something heavy and soft that falls on the street, 45 to 120 hertz. */
  body: {
    modes: [
      [1, 1, 0.2],
      [1.7, 0.5, 0.12],
      [2.6, 0.25, 0.08],
    ],
    impact: { volume: 0.7, seconds: 0.05, frequency: 900 },
  },
} as const satisfies Record<string, Material>;
