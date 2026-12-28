import type { SoundDesign } from "../design.ts";

// Several games have water, and somebody ends up in it every time.

/** Somebody heavy falls in. The bubbles come up afterwards. */
export const splash: SoundDesign = {
  name: "splash",
  seconds: 1.15,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 210],
        [0.12, 74],
      ],
      volume: [
        [0, 0.9],
        [0.22, 0],
      ],
      into: studio.dirt(4, studio.filter("lowpass", 900, 0.7)),
    });
    studio.noise({
      volume: [
        [0, 2.4],
        [0.09, 2],
        [0.75, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 700],
          [0.1, 2600],
          [0.7, 900],
        ],
        0.6,
      ),
    });
    // What was thrown up comes down again.
    for (let drop = 0; drop < 14; drop++) {
      const pitch = studio.between(500, 1500);
      studio.tone({
        at: 0.2 + drop * 0.045 + studio.between(0, 0.03),
        pitch: [
          [0, pitch],
          [0.035, pitch * 1.7],
        ],
        volume: [
          [0, 0.02],
          [0.006, studio.between(0.1, 0.3)],
          [0.04, 0],
        ],
      });
    }
  },
};

/** The same for something small, such as a plank. */
export const smallSplash: SoundDesign = {
  name: "small splash",
  seconds: 0.55,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.05, 0.5],
        [0.36, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 1100],
          [0.06, 2900],
          [0.36, 1400],
        ],
        0.8,
      ),
    });
    for (const [at, pitch] of [
      [0.12, 720],
      [0.21, 960],
      [0.33, 610],
    ] as const) {
      studio.tone({
        at,
        pitch: [
          [0, pitch],
          [0.04, pitch * 1.8],
        ],
        volume: [
          [0, 0.02],
          [0.008, 0.3],
          [0.05, 0],
        ],
      });
    }
  },
};
