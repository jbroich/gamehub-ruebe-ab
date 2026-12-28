import type { SoundDesign } from "../design.ts";
import { materials } from "../materials.ts";

// Everything around the game: buttons, choices, the map and the clock.

/** Any button: cardboard that gives way. */
export const press: SoundDesign = {
  name: "button",
  seconds: 0.09,
  level: "DETAIL",
  build(studio) {
    studio.strike(materials.wood, { pitch: 340, force: 0.7, ringing: 0.45 });
    studio.noise({
      volume: [
        [0, 0.5],
        [0.03, 0],
      ],
      into: studio.filter("bandpass", 2100, 0.8),
    });
  },
};

/** A decision is made: a stamp on wet paper. */
export const choose: SoundDesign = {
  name: "choice",
  seconds: 0.24,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 205, force: 1, ringing: 0.8 });
    studio.strike(materials.iron, {
      at: 0.004,
      pitch: 880,
      force: 0.3,
      ringing: 0.35,
    });
    studio.noise({
      at: 0.05,
      volume: [
        [0, 0.02],
        [0.03, 0.4],
        [0.13, 0],
      ],
      into: studio.filter("bandpass", 3200, 0.9),
    });
  },
};

/** The map is unfolded or folded, and it was never folded properly. */
export const unfold: SoundDesign = {
  name: "map",
  seconds: 0.42,
  level: "DETAIL",
  build(studio) {
    const paper = studio.filter("highpass", 900, 0.7);
    for (let fold = 0; fold < 9; fold++) {
      const at = fold * 0.035 + studio.between(0, 0.02);
      studio.noise({
        at,
        volume: [
          [0, 0.1],
          [0.008, studio.between(0.4, 1)],
          [studio.between(0.03, 0.08), 0],
        ],
        into: studio.filter("bandpass", studio.between(1500, 5200), 1.2, paper),
      });
    }
  },
};

/** The last seconds of a decision. Gets higher the less time is left. */
export const tick: SoundDesign = {
  name: "clock",
  seconds: 0.13,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.bone, { pitch: 1250, force: 1, ringing: 1.6 });
    studio.strike(materials.wood, { pitch: 520, force: 0.8, ringing: 0.6 });
    studio.strike(materials.iron, {
      at: 0.006,
      pitch: 1900,
      force: 0.3,
      ringing: 0.2,
    });
  },
};

/** Feierabend: the shutter comes down, and that was that. */
export const closingTime: SoundDesign = {
  name: "closing time",
  seconds: 1.9,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    // Slat after slat over the rail, faster and faster.
    let at = 0;
    for (let distance = 0.085; at < 0.88; distance *= 0.93) {
      const force = 0.25 + 0.4 * at;
      studio.strike(materials.sheet, {
        at,
        pitch: 420 - 130 * at + studio.between(-25, 25),
        force,
        ringing: 0.16,
      });
      at += Math.max(0.024, distance);
    }
    studio.noise({
      volume: [
        [0, 0.03],
        [0.7, 0.3],
        [0.9, 0],
      ],
      into: studio.filter("bandpass", 700, 0.8),
    });
    studio.strike(materials.sheet, { at: 0.92, pitch: 205, force: 1 });
    studio.strike(materials.barrel, { at: 0.92, pitch: 78, force: 1 });
    studio.strike(materials.iron, { at: 1.12, pitch: 620, force: 0.5 });
    studio.strike(materials.iron, {
      at: 1.24,
      pitch: 540,
      force: 0.35,
      ringing: 0.5,
    });
  },
};
