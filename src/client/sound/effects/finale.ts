import type { SoundDesign } from "../design.ts";
import { materials } from "../materials.ts";
import { blowHorn } from "../players.ts";
import { frequencyOf, type Studio } from "../studio.ts";

// The end of every game: the whistle, the stage and what everybody does there.

/** A pea in a whistle, blown by somebody who has had enough. */
function blowWhistle(studio: Studio, at: number, seconds: number): void {
  const trill = studio.flutter(38, 0.7, studio.filter("highpass", 1500));
  for (const [pitch, volume] of [
    [2380, 0.6],
    [2790, 0.5],
  ] as const) {
    studio.tone({
      at,
      pitch: [
        [0, pitch * 0.9],
        [0.03, pitch],
        [seconds, pitch * 0.97],
      ],
      shape: "triangle",
      volume: [
        [0, 0.02],
        [0.015, volume],
        [seconds * 0.8, volume],
        [seconds, 0],
      ],
      into: trill,
    });
  }
  studio.noise({
    at,
    volume: [
      [0, 0.35],
      [seconds, 0],
    ],
    into: studio.filter("bandpass", 3100, 1.5),
  });
}

/** Over! Something heavy hits the table, and two blows of a whistle. */
export const finalWhistle: SoundDesign = {
  name: "final whistle",
  seconds: 1.05,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.barrel, { pitch: 78, force: 1 });
    studio.strike(materials.wood, { pitch: 160, force: 1 });
    studio.strike(materials.sheet, { at: 0.01, pitch: 240, force: 0.7 });
    blowWhistle(studio, 0.02, 0.16);
    blowWhistle(studio, 0.24, 0.62);
  },
};

/** The shutter comes down, hits the ground, and goes up again. */
export const shutter: SoundDesign = {
  name: "shutter of the stage",
  seconds: 0.85,
  level: "EVENT",
  build(studio) {
    for (let slat = 0; slat < 7; slat++) {
      studio.strike(materials.sheet, {
        at: slat * 0.032,
        pitch: 420 - slat * 22,
        force: 0.5 + slat * 0.05,
        ringing: 0.2,
      });
    }
    studio.strike(materials.sheet, { at: 0.23, pitch: 205, force: 0.75 });
    studio.strike(materials.barrel, { at: 0.236, pitch: 74, force: 0.7 });
    for (let slat = 0; slat < 9; slat++) {
      studio.strike(materials.sheet, {
        at: 0.34 + slat * 0.034,
        pitch: 270 + slat * 24,
        force: 0.6 - slat * 0.04,
        ringing: 0.2,
      });
    }
  },
};

/** The name of the winner is nailed to the wall. */
export const titleHits: SoundDesign = {
  name: "title hits the wall",
  seconds: 0.4,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 150, force: 1 });
    studio.strike(materials.barrel, { pitch: 104, force: 0.8, ringing: 0.7 });
    studio.strike(materials.iron, { at: 0.012, pitch: 620, force: 0.4 });
  },
};

/** A tomato that has been ripe since last week. */
export const splat: SoundDesign = {
  name: "tomato hits",
  seconds: 0.36,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1.4],
        [0.05, 0.5],
        [0.24, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 1700],
          [0.22, 420],
        ],
        0.8,
      ),
    });
    studio.tone({
      pitch: [
        [0, 260],
        [0.1, 88],
      ],
      volume: [
        [0, 0.9],
        [0.15, 0],
      ],
      into: studio.dirt(4, studio.filter("lowpass", 1400)),
    });
    // What does not stick drips onto the ground.
    for (const [at, pitch] of [
      [0.17, 900],
      [0.25, 1240],
    ] as const) {
      studio.tone({
        at,
        pitch: [
          [0, pitch],
          [0.04, pitch * 1.6],
        ],
        volume: [
          [0, 0.02],
          [0.01, 0.28],
          [0.05, 0],
        ],
      });
    }
  },
};

/** An egg: first the shell, then the rest. */
export const eggCracks: SoundDesign = {
  name: "egg hits",
  seconds: 0.32,
  level: "ACTION",
  build(studio) {
    for (const [at, pitch] of [
      [0, 1500],
      [0.014, 2100],
      [0.03, 1750],
    ] as const) {
      studio.strike(materials.bone, { at, pitch, force: 0.9 });
    }
    studio.noise({
      at: 0.02,
      volume: [
        [0, 0.9],
        [0.2, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 1300],
          [0.25, 380],
        ],
        1.4,
      ),
    });
  },
};

/** Knarz and a crate. The crate loses. */
export const crateCrushed: SoundDesign = {
  name: "crate is crushed",
  seconds: 0.8,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 120, force: 1, ringing: 1.3 });
    studio.noise({
      volume: [
        [0, 1.2],
        [0.09, 0.5],
        [0.3, 0],
      ],
      into: studio.dirt(3, studio.filter("bandpass", 1500, 0.6)),
    });
    // Every board comes down on its own.
    for (let board = 0; board < 13; board++) {
      studio.strike(materials.wood, {
        at: 0.02 + 0.6 * (board / 13) ** 1.3 + studio.between(0, 0.03),
        pitch: studio.between(240, 620),
        force: studio.between(0.4, 0.8) * (1 - board / 20),
        ringing: 0.7,
      });
    }
  },
};

/** Zunder has eaten too much of the own kind. */
export const fireSpit: SoundDesign = {
  name: "fire is spat",
  seconds: 1.6,
  level: "EVENT",
  build(studio) {
    const roar = studio.flutter(23, 0.5, studio.filter("lowpass", 2600));
    studio.noise({
      volume: [
        [0, 0.1],
        [0.09, 1.3],
        [1.1, 0.9],
        [1.5, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 300],
          [0.14, 900],
          [1.4, 480],
        ],
        0.6,
        roar,
      ),
    });
    studio.tone({
      pitch: [
        [0, 70],
        [0.15, 128],
        [1.4, 82],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.05],
        [0.1, 0.5],
        [1.1, 0.35],
        [1.45, 0],
      ],
      into: studio.dirt(6, roar),
    });
  },
};

/** A long coat in the wind. */
export const coatFlies: SoundDesign = {
  name: "coat flies",
  seconds: 0.75,
  level: "EVENT",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.1],
        [0.07, 1.4],
        [0.3, 0.6],
        [0.7, 0],
      ],
      into: studio.flutter(
        [
          [0, 26],
          [0.7, 9],
        ],
        0.8,
        studio.filter("bandpass", 760, 0.7),
      ),
    });
    studio.strike(materials.body, { pitch: 120, force: 0.7 });
  },
};

/** A coin goes up from a thumb. */
export const coinFlicked: SoundDesign = {
  name: "coin is flicked",
  seconds: 0.75,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.coin, { pitch: 3300, force: 1, ringing: 3.5 });
    // It sings while it turns.
    studio.tone({
      at: 0.01,
      pitch: 4180,
      volume: [
        [0, 0.02],
        [0.02, 0.35],
        [0.7, 0],
      ],
      into: studio.flutter(27, 0.9),
    });
  },
};

/** Splitter plays the shovel. It has one note, and that one is wrong. */
export const shovelStroke: SoundDesign = {
  name: "shovel is played",
  seconds: 0.55,
  level: "EVENT",
  build(studio) {
    const amplifier = studio.dirt(14, studio.filter("lowpass", 3200, 0.9));
    for (const note of [40, 47, 52]) {
      const pitch = frequencyOf(note);
      studio.tone({
        pitch: [
          [0, pitch * 1.03],
          [0.05, pitch],
          [0.5, pitch * 0.985],
        ],
        shape: "sawtooth",
        volume: [
          [0, 0.5],
          [0.08, 0.32],
          [0.5, 0],
        ],
        into: amplifier,
      });
    }
    studio.strike(materials.sheet, { pitch: 360, force: 0.7, ringing: 0.6 });
  },
};

/** The handbag on its way around. */
export const bagSwings: SoundDesign = {
  name: "handbag swings",
  seconds: 0.36,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.05],
        [0.12, 1],
        [0.34, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 380],
          [0.13, 1250],
          [0.33, 420],
        ],
        1.8,
      ),
    });
  },
};

/** And its arrival. Nobody knows what is in there, but it is a lot. */
export const bagSlams: SoundDesign = {
  name: "handbag slams",
  seconds: 1.1,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 118, force: 1 });
    studio.strike(materials.body, { pitch: 82, force: 1 });
    studio.strike(materials.iron, { pitch: 520, force: 0.5 });
    for (let coin = 0; coin < 18; coin++) {
      studio.strike(materials.coin, {
        at: 0.05 + 0.85 * (coin / 18) ** 1.2 + studio.between(0, 0.03),
        pitch: studio.between(2500, 4300),
        force: studio.between(0.4, 0.8) * (1 - coin / 26),
      });
    }
  },
};

/** Too much sun on a corn cob. */
export const cornPops: SoundDesign = {
  name: "corn pops",
  seconds: 0.4,
  level: "ACTION",
  build(studio) {
    for (let grain = 0; grain < 8; grain++) {
      const at = grain * 0.034 + (grain > 0 ? studio.between(0, 0.02) : 0);
      const pitch = studio.between(330, 720);
      studio.tone({
        at,
        pitch: [
          [0, pitch * 2],
          [0.02, pitch],
        ],
        volume: [
          [0, 0.8],
          [0.05, 0],
        ],
      });
      studio.noise({
        at,
        volume: [
          [0, 0.6],
          [0.02, 0],
        ],
        into: studio.filter("bandpass", 2400, 0.9),
      });
    }
  },
};

/** One of many coins lands on the pile. */
export const coinCounted: SoundDesign = {
  name: "coin is counted",
  seconds: 0.22,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.coin, { pitch: 2700, force: 0.9, ringing: 1.2 });
    studio.strike(materials.wood, { pitch: 420, force: 0.35, ringing: 0.5 });
  },
};

/** The till is shut. That was all. */
export const paidOut: SoundDesign = {
  name: "all is paid",
  seconds: 0.7,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 210, force: 0.9 });
    studio.strike(materials.bell, {
      at: 0.05,
      pitch: 1175,
      force: 0.7,
      ringing: 0.22,
    });
    blowHorn(studio, {
      at: 0.05,
      pitch: frequencyOf(62),
      seconds: 0.12,
      volume: 0.35,
    });
    for (const [at, pitch] of [
      [0.06, 2900],
      [0.12, 3500],
    ] as const) {
      studio.strike(materials.coin, { at, pitch, force: 0.8 });
    }
  },
};
