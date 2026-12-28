import { materials } from "../materials.ts";
import {
  playBrass,
  playClarinet,
  squeezeAccordion,
  whistleNote,
} from "../players.ts";
import { pluckString } from "../strings.ts";
import type { Studio, Target } from "../studio.ts";
import { Instrument } from "./instrument.ts";

// The band: whatever can be carried down into a cellar, and what lies around
// there. Everybody has several recordings of every note.

/** A box around strings: it is louder at some pitches than at others. */
function createBody(
  studio: Studio,
  resonances: readonly (readonly [hertz: number, volume: number])[],
  into?: Target,
): Target {
  const input = studio.fader(1, into);
  for (const [hertz, volume] of resonances) {
    input.connect(
      studio.filter("bandpass", hertz, 2.2, studio.fader(volume, into)),
    );
  }
  return input;
}

/** As tall as whoever plays it. Every note begins with a thumb. */
export const bass = new Instrument({
  name: "bass",
  seconds: 1.7,
  range: [28, 52],
  release: 0.09,
  takes: 2,
  brightness: 3600,
  room: 0.35,
  build(studio, pitch) {
    const body = createBody(studio, [
      [104, 0.5],
      [215, 0.8],
      [460, 0.8],
      [900, 0.7],
    ]);
    pluckString(studio, {
      pitch,
      seconds: 1.7,
      ring: 3.2,
      dull: [2000, 0.55],
      place: 0.17,
      hardness: 3000,
      scratch: 0.14,
      volume: 0.9,
      // A bit of it is dirt, or a laptop would not play it at all.
      into: studio.dirt(
        3.4,
        studio.filter(
          "highpass",
          55,
          0.7,
          studio.filter("lowpass", 3400, 0.6, body),
        ),
      ),
    });
    studio.tone({
      pitch: [
        [0, pitch * 1.01],
        [0.12, pitch],
      ],
      volume: [
        [0, 0.01],
        [0.03, 0.26],
        [0.5, 0.13],
        [1.65, 0],
      ],
    });
    studio.strike(materials.wood, { pitch: 150, force: 0.25, ringing: 0.4 });
    studio.noise({
      volume: [
        [0, 0.2],
        [0.02, 0],
      ],
      into: studio.filter("bandpass", 1700, 0.8),
    });
  },
});

/** Right at the bridge, over an amplifier from the scrapyard. */
export const guitar = new Instrument({
  name: "guitar",
  seconds: 1.8,
  range: [40, 82],
  release: 0.08,
  pan: -0.55,
  takes: 2,
  brightness: 5200,
  room: 1.7,
  build(studio, pitch) {
    const amplifier = studio.flutter(
      5.6,
      0.22,
      studio.filter("lowpass", 4600, 0.9),
    );
    const speaker = createBody(
      studio,
      [
        [240, 0.35],
        [2300, 0.6],
      ],
      amplifier,
    );
    pluckString(studio, {
      pitch,
      seconds: 1.8,
      ring: 4,
      dull: [2600, 0.7],
      place: 0.11,
      hardness: 7000,
      scratch: 0.22,
      strings: 2,
      spread: 1.2,
      into: studio.dirt(2.6, studio.filter("highpass", 110, 0.7, speaker)),
    });
  },
});

/** A cigar box with a neck, and a skin instead of a lid. */
export const banjo = new Instrument({
  name: "banjo",
  seconds: 0.95,
  range: [48, 88],
  release: 0.05,
  pan: 0.46,
  takes: 2,
  brightness: 7000,
  room: 0.9,
  build(studio, pitch) {
    const skin = createBody(studio, [
      [480, 0.9],
      [860, 0.7],
      [2900, 0.5],
    ]);
    pluckString(studio, {
      pitch,
      seconds: 0.95,
      ring: 1.1,
      dull: [2400, 0.2],
      place: 0.09,
      hardness: 11_000,
      scratch: 0.3,
      strings: 1,
      into: studio.filter("highpass", 190, 0.7, skin),
    });
    studio.strike(materials.bone, { pitch: 930, force: 0.16, ringing: 0.4 });
  },
});

/** Three strings for every note, and nobody has tuned any of them since 1933. */
export const piano = new Instrument({
  name: "piano",
  seconds: 1.9,
  range: [36, 91],
  release: 0.12,
  pan: -0.18,
  takes: 2,
  brightness: 5600,
  room: 0.8,
  build(studio, pitch) {
    const board = createBody(studio, [
      [180, 0.4],
      [340, 0.5],
      [1250, 0.4],
    ]);
    pluckString(studio, {
      pitch,
      seconds: 1.9,
      ring: Math.max(1.4, 5 - pitch / 260),
      dull: [Math.max(1800, pitch * 3.4), 0.55],
      place: 0.13,
      hardness: Math.max(3800, pitch * 7),
      scratch: 0.1,
      strings: 3,
      spread: 6.5,
      into: studio.filter("highpass", 70, 0.7, board),
    });
    // The hammer, with a nail in it.
    studio.strike(materials.wood, { pitch: 320, force: 0.2, ringing: 0.4 });
    studio.strike(materials.bone, { pitch: 2100, force: 0.1, ringing: 0.4 });
  },
});

/** Several violins that are not allowed to use their bows. */
export const pizzicato = new Instrument({
  name: "pizzicato",
  seconds: 0.7,
  range: [43, 86],
  release: 0.06,
  pan: 0.24,
  takes: 2,
  brightness: 4200,
  room: 1.6,
  build(studio, pitch) {
    const wood = createBody(studio, [
      [290, 0.8],
      [560, 0.6],
      [1100, 0.3],
    ]);
    for (let player = 0; player < 3; player++) {
      pluckString(studio, {
        at: player * 0.005 + studio.random() * 0.006,
        pitch: pitch * 2 ** (studio.between(-6, 6) / 1200),
        seconds: 0.68,
        ring: 0.62,
        dull: [1300, 0.13],
        place: 0.28,
        hardness: 3200,
        scratch: 0.14,
        strings: 1,
        volume: 0.4,
        into: wood,
      });
    }
  },
});

/** Two trombones who agree on almost everything. */
export const horn = new Instrument({
  name: "horn",
  seconds: 1.9,
  range: [43, 77],
  release: 0.09,
  pan: -0.38,
  takes: 2,
  brightness: 5200,
  room: 1.2,
  build: (studio, pitch) =>
    playBrass(studio, { pitch, seconds: 1.76, players: 2, bell: 560 }),
});

/** Smaller, and always in front. */
export const trumpet = new Instrument({
  name: "trumpet",
  seconds: 1.5,
  range: [55, 86],
  release: 0.08,
  pan: 0.24,
  takes: 2,
  brightness: 7500,
  room: 1.2,
  build: (studio, pitch) =>
    playBrass(studio, {
      pitch,
      seconds: 1.38,
      players: 2,
      bell: 1050,
      bite: 1.25,
    }),
});

/** A sink plunger in front of the bell. It says things without saying them. */
export const mutedTrumpet = new Instrument({
  name: "muted trumpet",
  seconds: 1.3,
  range: [55, 84],
  release: 0.07,
  pan: 0.32,
  takes: 2,
  brightness: 5000,
  room: 1.5,
  build(studio, pitch) {
    const plunger = studio.filter(
      "bandpass",
      [
        [0, 620],
        [0.13, 1750],
        [0.5, 1300],
        [1.25, 760],
      ],
      1.5,
    );
    const buzz = studio.filter("bandpass", 2900, 2, studio.fader(0.35));
    for (const into of [plunger, buzz]) {
      playBrass(studio, {
        pitch,
        seconds: 1.18,
        bell: 1200,
        bite: 1.6,
        into: studio.filter("highpass", 420, 0.7, into),
      });
    }
  },
});

export const clarinet = new Instrument({
  name: "clarinet",
  seconds: 1.7,
  range: [50, 89],
  release: 0.07,
  pan: -0.2,
  takes: 2,
  brightness: 5200,
  room: 1.2,
  build: (studio, pitch) => playClarinet(studio, { pitch, seconds: 1.58 }),
});

/** Whoever has the tune has it on their lips. */
export const whistle = new Instrument({
  name: "whistle",
  seconds: 1.8,
  range: [67, 96],
  release: 0.07,
  pan: 0.08,
  takes: 2,
  room: 1.7,
  build: (studio, pitch) => whistleNote(studio, { pitch, seconds: 1.68 }),
});

export const accordion = new Instrument({
  name: "accordion",
  seconds: 2.2,
  range: [48, 85],
  release: 0.08,
  pan: 0.62,
  brightness: 5200,
  room: 0.9,
  build: (studio, pitch) => squeezeAccordion(studio, { pitch, seconds: 2.1 }),
});

/** Beer bottles, filled with care until they were in tune. */
export const bottles = new Instrument({
  name: "bottles",
  seconds: 0.95,
  range: [67, 98],
  pan: 0.5,
  room: 1.6,
  build(studio, pitch) {
    studio.strike(materials.glass, { pitch, force: 0.6, ringing: 2.4 });
    studio.tone({
      pitch,
      volume: [
        [0, 0.02],
        [0.012, 0.4],
        [0.7, 0],
      ],
    });
  },
});

/** Barrels of different sizes, for everything that is about to begin. */
export const toms = new Instrument({
  name: "toms",
  seconds: 0.75,
  range: [38, 56],
  pan: -0.12,
  takes: 2,
  brightness: 2400,
  room: 0.9,
  build(studio, pitch) {
    studio.tone({
      pitch: [
        [0, pitch * 1.75],
        [0.05, pitch * 1.08],
        [0.4, pitch],
      ],
      volume: [
        [0, 1],
        [0.06, 0.75],
        [0.6, 0],
      ],
      into: studio.dirt(2.4, studio.filter("lowpass", 1800)),
    });
    studio.strike(materials.barrel, { pitch: pitch * 1.5, force: 0.5 });
    studio.noise({
      volume: [
        [0, 0.5],
        [0.025, 0],
      ],
      into: studio.filter("bandpass", 2200, 0.7),
    });
  },
});

interface Hit {
  readonly seconds: number;
  readonly pan?: number;
  readonly takes?: number;
  readonly brightness?: number;
  readonly room?: number;
  build(studio: Studio): void;
}

function createPercussion(name: string, hit: Hit): Instrument {
  return new Instrument({ name, range: [60, 60], takes: 3, ...hit });
}

/** The largest barrel, kicked from the side. */
export const barrel = createPercussion("barrel", {
  seconds: 0.45,
  brightness: 5200,
  room: 0.3,
  build(studio) {
    studio.tone({
      pitch: [
        [0, 210],
        [0.028, 88],
        [0.12, 56],
        [0.4, 47],
      ],
      volume: [
        [0, 1],
        [0.07, 0.85],
        [0.38, 0],
      ],
      into: studio.dirt(4, studio.filter("lowpass", 2400)),
    });
    studio.strike(materials.barrel, {
      pitch: studio.between(118, 124),
      force: 0.5,
      ringing: 0.4,
    });
    // The toe, so that it can be heard on small speakers.
    studio.noise({
      volume: [
        [0, 1.6],
        [0.016, 0],
      ],
      into: studio.filter("bandpass", studio.between(2100, 2700), 0.7),
    });
  },
});

/** A crate with a handful of chain links in it. Takes the place of the snare. */
export const crate = createPercussion("crate", {
  seconds: 0.34,
  pan: 0.06,
  brightness: 6500,
  room: 0.9,
  build(studio) {
    studio.tone({
      pitch: [
        [0, 262],
        [0.03, 192],
        [0.14, 178],
      ],
      volume: [
        [0, 0.75],
        [0.13, 0],
      ],
    });
    studio.strike(materials.wood, {
      pitch: studio.between(212, 226),
      force: 0.7,
    });
    studio.noise({
      volume: [
        [0, 0.95],
        [0.035, 0.5],
        [0.21, 0],
      ],
      into: studio.filter("bandpass", studio.between(3100, 3600), 0.55),
    });
    studio.noise({
      at: 0.004,
      volume: [
        [0, 0.4],
        [0.13, 0],
      ],
      into: studio.filter("highpass", 6200),
    });
  },
});

/** Straw on the lid of a crate, for everything that has to stay quiet. */
export const broom = createPercussion("broom", {
  seconds: 0.26,
  pan: 0.1,
  brightness: 6000,
  room: 0.7,
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.15],
        [0.035, 1],
        [0.1, 0.35],
        [0.24, 0],
      ],
      into: studio.filter("bandpass", studio.between(3300, 4300), 0.6),
    });
    studio.strike(materials.wood, { at: 0.02, pitch: 260, force: 0.14 });
  },
});

/** Thin metal: six pitches that have nothing to do with each other. */
function hitMetal(studio: Studio, seconds: number, volume = 1): void {
  const rim = studio.filter("highpass", 6400, 0.8);
  for (const pitch of [2053, 3047, 3691, 5229, 5404, 7997]) {
    studio.tone({
      pitch: pitch * studio.between(0.985, 1.015),
      shape: "square",
      volume: [
        [0, 0.14 * volume],
        [seconds * 0.35, 0.05 * volume],
        [seconds, 0],
      ],
      into: rim,
    });
  }
  studio.noise({
    volume: [
      [0, 0.55 * volume],
      [seconds * 0.3, 0.17 * volume],
      [seconds, 0],
    ],
    into: rim,
  });
}

/** Two lids of a pot, held together. */
export const lids = createPercussion("lids", {
  seconds: 0.08,
  pan: 0.3,
  brightness: 11_000,
  room: 0.4,
  build: (studio) => hitMetal(studio, studio.between(0.045, 0.065)),
});

/** The same, but somebody lets go of them. */
export const openLids = createPercussion("open lids", {
  seconds: 0.42,
  pan: 0.3,
  takes: 2,
  brightness: 11_000,
  room: 0.5,
  build: (studio) => hitMetal(studio, 0.38),
});

/** The roof of a car. Something begins now. */
export const crash = createPercussion("roof", {
  seconds: 1.9,
  pan: -0.36,
  takes: 1,
  brightness: 9000,
  build(studio) {
    hitMetal(studio, 1.7, 0.7);
    studio.strike(materials.sheet, { pitch: 410, force: 0.6, ringing: 2 });
    studio.noise({
      volume: [
        [0, 0.8],
        [0.3, 0.25],
        [1.8, 0],
      ],
      into: studio.filter("bandpass", 4800, 0.5),
    });
  },
});

/** Everybody who has no instrument. */
export const claps = createPercussion("claps", {
  seconds: 0.3,
  pan: -0.08,
  brightness: 7000,
  room: 1.3,
  build(studio) {
    for (let hand = 0; hand < 5; hand++) {
      studio.noise({
        at: hand === 0 ? 0 : studio.between(0.003, 0.026),
        volume: [
          [0, 0.6],
          [0.012, 0.2],
          [studio.between(0.07, 0.15), 0],
        ],
        into: studio.filter("bandpass", studio.between(950, 1900), 1.1),
      });
    }
  },
});

/** The lid of the same barrel. */
export const lid = createPercussion("lid", {
  seconds: 0.5,
  pan: -0.24,
  takes: 2,
  brightness: 4200,
  build(studio) {
    studio.strike(materials.barrel, {
      pitch: studio.between(154, 162),
      force: 0.9,
    });
    studio.strike(materials.sheet, { pitch: 380, force: 0.35, ringing: 0.4 });
  },
});

/** Knuckles on thin wood */
export const knuckles = createPercussion("knuckles", {
  seconds: 0.12,
  pan: -0.5,
  brightness: 5000,
  build(studio) {
    const pitch = studio.between(585, 635);
    studio.strike(materials.wood, { pitch, force: 0.8, ringing: 0.6 });
    studio.strike(materials.bone, { pitch: pitch * 2.2, force: 0.5 });
  },
});

/** A chain that somebody shakes, for everything that rustles along. */
export const chain = createPercussion("chain", {
  seconds: 0.13,
  pan: 0.52,
  brightness: 11_000,
  room: 0.5,
  build(studio) {
    const rattle = studio.filter("highpass", 4200);
    studio.noise({
      volume: [
        [0, 0.05],
        [0.014, 0.8],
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
  },
});

/** A pipe, somewhere in the back of the hall. */
export const pipe = createPercussion("pipe", {
  seconds: 0.7,
  pan: -0.6,
  takes: 1,
  brightness: 7000,
  room: 1.6,
  build: (studio) =>
    studio.strike(materials.iron, { pitch: 740, force: 0.6, ringing: 1.2 }),
});

/** Somebody works here, and they are not alone. */
export const anvil = createPercussion("anvil", {
  seconds: 0.6,
  pan: 0.4,
  takes: 2,
  brightness: 7500,
  room: 1.4,
  build(studio) {
    const pitch = studio.between(1010, 1040);
    studio.strike(materials.iron, { pitch, force: 0.9, ringing: 0.8 });
    studio.strike(materials.sheet, { pitch: 610, force: 0.25, ringing: 0.3 });
  },
});

export const percussion = [
  barrel,
  crate,
  broom,
  lids,
  openLids,
  crash,
  claps,
  lid,
  knuckles,
  chain,
  pipe,
  anvil,
] as const;
