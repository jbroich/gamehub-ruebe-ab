import type { SoundDesign } from "../design.ts";
import { materials } from "../materials.ts";
import { squeezeAccordion } from "../players.ts";
import { frequencyOf } from "../studio.ts";

// How it sounds if somebody has done something, for every game.

/** Points: a cork pops out of a bottle, and the glass rings once. */
export const point: SoundDesign = {
  name: "point",
  seconds: 0.4,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 260],
        [0.045, 940],
      ],
      volume: [
        [0, 0.3],
        [0.03, 1],
        [0.065, 0],
      ],
    });
    studio.noise({
      at: 0.035,
      volume: [
        [0, 0.7],
        [0.03, 0],
      ],
      into: studio.filter("bandpass", 1500, 0.8),
    });
    studio.strike(materials.glass, {
      at: 0.045,
      pitch: 1320,
      force: 0.9,
      ringing: 1.5,
    });
    studio.strike(materials.wood, { at: 0.045, pitch: 330, force: 0.5 });
  },
};

/** They are gone again, and somebody sighs about it. */
export const pointLost: SoundDesign = {
  name: "point lost",
  seconds: 0.55,
  level: "EVENT",
  build(studio) {
    for (const [at, note] of [
      [0, 62],
      [0.13, 57],
    ] as const) {
      const pitch = frequencyOf(note);
      squeezeAccordion(studio, {
        at,
        pitch: [
          [0, pitch],
          [0.1, pitch],
          [0.3, pitch * 0.8],
        ],
        seconds: 0.3,
        volume: 0.8,
      });
    }
    studio.strike(materials.sheet, { pitch: 310, force: 0.5, ringing: 0.4 });
  },
};

/** Something is in one's hands that was not there before. */
export const taken: SoundDesign = {
  name: "taken",
  seconds: 0.2,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 420, force: 0.8, ringing: 0.7 });
    studio.tone({
      pitch: [
        [0, 360],
        [0.09, 820],
      ],
      shape: "triangle",
      volume: [
        [0, 0.1],
        [0.02, 0.7],
        [0.16, 0],
      ],
    });
    studio.noise({
      volume: [
        [0, 0.4],
        [0.05, 0],
      ],
      into: studio.filter("bandpass", 2600, 0.9),
    });
  },
};

/** It is where it belongs: slammed onto the counter, and the till opens. */
export const brought: SoundDesign = {
  name: "brought",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 165, force: 1, ringing: 0.9 });
    studio.strike(materials.barrel, { pitch: 118, force: 0.6, ringing: 0.6 });
    studio.strike(materials.iron, {
      at: 0.07,
      pitch: 1180,
      force: 0.7,
      ringing: 0.8,
    });
    studio.strike(materials.glass, {
      at: 0.07,
      pitch: 1760,
      force: 0.9,
      ringing: 1.6,
    });
  },
};

/** Something hard meets something soft that did not see it coming. */
export const struck: SoundDesign = {
  name: "struck",
  seconds: 0.4,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.body, { pitch: 105, force: 1 });
    studio.strike(materials.sheet, {
      at: 0.008,
      pitch: 340,
      force: 0.7,
      ringing: 0.35,
    });
    studio.tone({
      pitch: [
        [0, 520],
        [0.12, 170],
        [0.3, 110],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.5],
        [0.08, 0.35],
        [0.32, 0],
      ],
      into: studio.dirt(4, studio.filter("lowpass", 1800)),
    });
  },
};

/** It slips away, bounces twice and is somebody else's. */
export const lost: SoundDesign = {
  name: "lost",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 640],
        [0.2, 230],
      ],
      shape: "triangle",
      volume: [
        [0, 0.6],
        [0.22, 0],
      ],
    });
    for (const [at, force] of [
      [0.16, 0.9],
      [0.28, 0.6],
      [0.36, 0.35],
    ] as const) {
      studio.strike(materials.wood, { at, pitch: 300, force, ringing: 0.5 });
    }
  },
};

/** Look out! Two short knocks on a pipe. */
export const warning: SoundDesign = {
  name: "warning",
  seconds: 0.38,
  level: "EVENT",
  build(studio) {
    for (const at of [0, 0.14]) {
      studio.strike(materials.iron, { at, pitch: 990, ringing: 0.6 });
      studio.tone({
        at,
        pitch: 740,
        shape: "square",
        volume: [
          [0, 0.02],
          [0.01, 0.35],
          [0.08, 0.3],
          [0.1, 0],
        ],
        into: studio.filter("lowpass", 2400),
      });
    }
  },
};
