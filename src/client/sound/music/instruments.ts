import { materials } from "../materials.ts";
import { blowHorn, squeezeAccordion } from "../players.ts";
import type { Studio } from "../studio.ts";
import { Instrument } from "./instrument.ts";

/** Something between a tuba and a string that is about to break. */
export const bass = new Instrument({
  name: "bass",
  seconds: 1.5,
  range: [30, 50],
  release: 0.1,
  build(studio, pitch) {
    // The dirt is what a laptop plays of it, the rest needs real speakers.
    const speaker = studio.filter(
      "lowpass",
      [
        [0, 420],
        [0.03, 1500],
        [0.25, 700],
        [1.4, 380],
      ],
      1.2,
    );
    const volume = [
      [0, 0.05],
      [0.012, 1],
      [0.14, 0.6],
      [0.5, 0.26],
      [1.45, 0.08],
      [1.5, 0],
    ] as const;
    const dirty = studio.dirt(7, speaker);
    studio.tone({
      pitch: [
        [0, pitch * 0.92],
        [0.03, pitch],
      ],
      shape: "sawtooth",
      volume,
      into: studio.fader(0.6, dirty),
    });
    studio.tone({
      pitch: pitch * 1.003,
      shape: "triangle",
      volume,
      into: studio.fader(0.6, dirty),
    });
    studio.noise({
      volume: [
        [0, 0.5],
        [0.03, 0],
      ],
      into: studio.filter("bandpass", 1100, 0.8),
    });
  },
});

export const horn = new Instrument({
  name: "horn",
  seconds: 1.9,
  range: [50, 77],
  release: 0.12,
  pan: 0.3,
  build: (studio, pitch) => blowHorn(studio, { pitch, seconds: 1.78 }),
});

export const accordion = new Instrument({
  name: "accordion",
  seconds: 2.2,
  range: [52, 85],
  release: 0.1,
  pan: -0.35,
  build: (studio, pitch) => squeezeAccordion(studio, { pitch, seconds: 2.1 }),
});

/** Beer bottles, filled with care until they were in tune. */
export const bottles = new Instrument({
  name: "bottles",
  seconds: 0.75,
  range: [72, 96],
  pan: 0.5,
  build(studio, pitch) {
    studio.strike(materials.glass, { pitch, force: 0.6, ringing: 2.6 });
    studio.tone({
      pitch,
      volume: [
        [0, 0.02],
        [0.012, 0.4],
        [0.5, 0],
      ],
    });
  },
});

function createPercussion(
  name: string,
  seconds: number,
  pan: number,
  build: (studio: Studio) => void,
): Instrument {
  return new Instrument({ name, seconds, pan, range: [60, 60], build });
}

/** An oil barrel, hit with a fist. Takes the place of the bass drum. */
export const barrel = createPercussion("barrel", 0.42, 0, (studio) => {
  studio.tone({
    pitch: [
      [0, 175],
      [0.05, 74],
      [0.3, 52],
    ],
    volume: [
      [0, 1],
      [0.32, 0],
    ],
    into: studio.dirt(3, studio.filter("lowpass", 900)),
  });
  studio.strike(materials.barrel, { pitch: 92, force: 0.8, ringing: 0.7 });
});

/** The lid of the same barrel. */
export const lid = createPercussion("lid", 0.5, -0.2, (studio) => {
  studio.strike(materials.barrel, { pitch: 158, force: 0.9 });
  studio.strike(materials.sheet, { pitch: 380, force: 0.4, ringing: 0.4 });
});

/** A crate that is hit with a plank. Takes the place of the snare. */
export const crate = createPercussion("crate", 0.24, 0.12, (studio) => {
  studio.strike(materials.wood, { pitch: 215, force: 1 });
  studio.strike(materials.wood, { at: 0.004, pitch: 372, force: 0.7 });
  studio.noise({
    volume: [
      [0, 0.9],
      [0.13, 0],
    ],
    into: studio.filter("bandpass", 2300, 0.7),
  });
});

/** Knuckles on thin wood */
export const knuckles = createPercussion("knuckles", 0.12, -0.45, (studio) => {
  studio.strike(materials.wood, { pitch: 610, force: 0.8, ringing: 0.6 });
  studio.strike(materials.bone, { pitch: 1350, force: 0.5 });
});

/** A chain that somebody shakes, for everything that rustles along. */
export const chain = createPercussion("chain", 0.13, 0.4, (studio) => {
  const rattle = studio.filter("highpass", 4200);
  studio.noise({
    volume: [
      [0, 0.05],
      [0.012, 0.8],
      [0.09, 0],
    ],
    into: rattle,
  });
  for (let link = 0; link < 5; link++) {
    studio.strike(materials.coin, {
      at: link * 0.014,
      pitch: studio.between(3900, 6800),
      force: 0.45,
      ringing: 0.35,
      into: rattle,
    });
  }
});

/** A pipe, somewhere in the back of the hall. */
export const pipe = createPercussion("pipe", 0.7, -0.6, (studio) => {
  studio.strike(materials.iron, { pitch: 740, force: 0.6, ringing: 1.2 });
});

export const percussion = [barrel, lid, crate, knuckles, chain, pipe] as const;
