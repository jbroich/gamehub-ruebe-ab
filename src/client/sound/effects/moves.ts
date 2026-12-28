import type { SoundDesign } from "../design.ts";
import { materials } from "../materials.ts";

/** Somebody takes off. Clothes and leaves, nobody says anything. */
export const jump: SoundDesign = {
  name: "jump",
  seconds: 0.26,
  level: "DETAIL",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.02],
        [0.05, 1],
        [0.25, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 420],
          [0.22, 2300],
        ],
        1.1,
      ),
    });
    studio.tone({
      pitch: [
        [0, 190],
        [0.12, 420],
      ],
      shape: "triangle",
      volume: [
        [0, 0.02],
        [0.02, 0.32],
        [0.13, 0],
      ],
    });
  },
};

/** The rest of the body arrives, after the feet. */
export const landing: SoundDesign = {
  name: "landing",
  seconds: 0.28,
  level: "ACTION",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 210],
        [0.09, 72],
      ],
      volume: [
        [0, 1],
        [0.22, 0],
      ],
      into: studio.dirt(5, studio.filter("lowpass", 1100)),
    });
    studio.strike(materials.wood, { pitch: 190, force: 0.8, ringing: 0.6 });
    studio.noise({
      at: 0.01,
      volume: [
        [0, 0.6],
        [0.1, 0],
      ],
      into: studio.filter("bandpass", 1100, 0.6),
    });
  },
};

/** Both arms go forward, whether they meet somebody or not. */
export const shove: SoundDesign = {
  name: "shove",
  seconds: 0.2,
  level: "DETAIL",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.05],
        [0.045, 1],
        [0.19, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 2600],
          [0.18, 480],
        ],
        1.3,
      ),
    });
  },
};

/** And here they do: a flat smack and what it does to a vegetable. */
export const hit: SoundDesign = {
  name: "hit",
  seconds: 0.3,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.05, 0],
      ],
      into: studio.filter("bandpass", 1900, 0.6),
    });
    const crushed = studio.dirt(8, studio.filter("lowpass", 2400));
    studio.tone({
      pitch: [
        [0, 240],
        [0.07, 92],
        [0.24, 66],
      ],
      volume: [
        [0, 1],
        [0.27, 0],
      ],
      into: crushed,
    });
    studio.strike(materials.wood, { at: 0.012, pitch: 260, ringing: 0.5 });
  },
};
