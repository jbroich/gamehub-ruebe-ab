import type { SoundDesign } from "../design.ts";
import { materials } from "../materials.ts";
import { blowHorn } from "../players.ts";
import { frequencyOf } from "../studio.ts";

// Everybody throws the dice of the board in their own way. What the dice do on
// the ground is `dieHit`.

/** A crate that was dropped, not put down. */
export const crateLands: SoundDesign = {
  name: "crate is dropped",
  seconds: 0.4,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 150, force: 1 });
    studio.strike(materials.body, { pitch: 96, force: 0.7 });
    // Something rattles in there.
    for (const [at, pitch] of [
      [0.04, 880],
      [0.09, 1120],
    ] as const) {
      studio.strike(materials.bone, { at, pitch, force: 0.45 });
    }
  },
};

/** Two fists and no crate. */
export const crateSmashed: SoundDesign = {
  name: "crate is smashed",
  seconds: 0.6,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 112, force: 1, ringing: 1.2 });
    studio.strike(materials.barrel, { pitch: 84, force: 0.7, ringing: 0.5 });
    studio.noise({
      volume: [
        [0, 1.3],
        [0.07, 0.5],
        [0.22, 0],
      ],
      into: studio.dirt(3, studio.filter("bandpass", 1600, 0.6)),
    });
    for (let board = 0; board < 9; board++) {
      studio.strike(materials.wood, {
        at: 0.02 + 0.4 * (board / 9) ** 1.2 + studio.between(0, 0.03),
        pitch: studio.between(260, 640),
        force: studio.between(0.4, 0.8) * (1 - board / 13),
        ringing: 0.6,
      });
    }
  },
};

/** All the air that a chili can hold. */
export const deepBreath: SoundDesign = {
  name: "deep breath",
  seconds: 0.4,
  level: "DETAIL",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.05],
        [0.3, 1],
        [0.38, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 600],
          [0.34, 1900],
        ],
        1.6,
      ),
    });
  },
};

/** Fire, and two hard things in it. */
export const diceSpat: SoundDesign = {
  name: "dice are spat",
  seconds: 0.65,
  level: "EVENT",
  build(studio) {
    const roar = studio.flutter(27, 0.5, studio.filter("lowpass", 2800));
    studio.noise({
      volume: [
        [0, 0.2],
        [0.04, 1.4],
        [0.34, 0.8],
        [0.6, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 380],
          [0.07, 1150],
          [0.55, 480],
        ],
        0.6,
        roar,
      ),
    });
    studio.tone({
      pitch: [
        [0, 90],
        [0.07, 150],
        [0.5, 86],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.1],
        [0.04, 0.5],
        [0.5, 0],
      ],
      into: studio.dirt(6, roar),
    });
    for (const at of [0.04, 0.15]) {
      studio.strike(materials.bone, { at, pitch: 720, force: 0.9 });
    }
  },
};

/** Two dice on their way down a silk lining. */
export const sleeveShaken: SoundDesign = {
  name: "sleeve is shaken",
  seconds: 0.34,
  level: "DETAIL",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.1],
        [0.06, 1],
        [0.18, 0.3],
        [0.3, 0],
      ],
      into: studio.filter("bandpass", 2600, 1),
    });
    for (const [at, pitch] of [
      [0.12, 1350],
      [0.18, 1600],
    ] as const) {
      studio.strike(materials.bone, { at, pitch, force: 0.8 });
    }
  },
};

/** A flick of the wrist, as if it was nothing. */
export const diceFlicked: SoundDesign = {
  name: "dice are flicked",
  seconds: 0.42,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.bone, { pitch: 1500, force: 0.9 });
    studio.noise({
      volume: [
        [0, 0.1],
        [0.07, 1],
        [0.36, 0],
      ],
      into: studio.flutter(
        24,
        0.6,
        studio.filter(
          "bandpass",
          [
            [0, 900],
            [0.1, 2200],
            [0.36, 700],
          ],
          1.4,
        ),
      ),
    });
  },
};

/** A boot with a steel cap. */
export const diceKicked: SoundDesign = {
  name: "dice are kicked",
  seconds: 0.55,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.body, { pitch: 105, force: 1 });
    studio.strike(materials.bone, { pitch: 640, force: 1, ringing: 1.4 });
    studio.strike(materials.wood, { at: 0.008, pitch: 230, force: 0.9 });
    // They go up and are gone for a while.
    studio.tone({
      at: 0.03,
      pitch: [
        [0, 500],
        [0.42, 1900],
      ],
      volume: [
        [0, 0.02],
        [0.05, 0.22],
        [0.46, 0],
      ],
      into: studio.flutter(21, 0.7),
    });
  },
};

/** A clasp, and a bag that has never been this way up. */
export const bagTurned: SoundDesign = {
  name: "handbag is turned over",
  seconds: 0.34,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.iron, { pitch: 1250, force: 0.7, ringing: 0.4 });
    studio.noise({
      at: 0.03,
      volume: [
        [0, 0.1],
        [0.12, 1],
        [0.28, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 420],
          [0.14, 1200],
          [0.28, 500],
        ],
        1.5,
      ),
    });
  },
};

/** Coins, a key, teeth, and whatever that was. */
export const bagEmptied: SoundDesign = {
  name: "handbag is emptied",
  seconds: 0.8,
  level: "EVENT",
  build(studio) {
    for (const at of [0, 0.12, 0.24]) {
      studio.strike(materials.body, { at, pitch: 118, force: 0.8 });
    }
    for (let thing = 0; thing < 16; thing++) {
      const at = 0.02 + 0.6 * (thing / 16) + studio.between(0, 0.04);
      const force = studio.between(0.4, 0.8) * (1 - thing / 28);
      const material = [materials.coin, materials.wood, materials.iron][
        thing % 3
      ];
      if (!material) continue;
      const pitch = [
        studio.between(2300, 3900),
        studio.between(380, 700),
        studio.between(700, 1300),
      ][thing % 3];
      studio.strike(material, { at, pitch: pitch ?? 600, force, ringing: 0.6 });
    }
  },
};

/** It is about to happen. */
export const cornSizzles: SoundDesign = {
  name: "corn sizzles",
  seconds: 0.45,
  level: "DETAIL",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.1],
        [0.38, 1],
        [0.43, 0],
      ],
      into: studio.flutter(
        [
          [0, 19],
          [0.4, 46],
        ],
        0.7,
        studio.filter("highpass", 2800),
      ),
    });
    studio.tone({
      pitch: [
        [0, 190],
        [0.4, 420],
      ],
      shape: "triangle",
      volume: [
        [0, 0.05],
        [0.38, 0.4],
        [0.43, 0],
      ],
    });
  },
};

/** Everything at once, and then the rest. */
export const cornBursts: SoundDesign = {
  name: "corn bursts",
  seconds: 0.55,
  level: "EVENT",
  build(studio) {
    for (let grain = 0; grain < 13; grain++) {
      const at =
        0.4 * (grain / 13) ** 1.3 + (grain ? studio.between(0, 0.02) : 0);
      const pitch = grain === 0 ? 260 : studio.between(330, 740);
      const force = grain === 0 ? 1.2 : 0.8;
      studio.tone({
        at,
        pitch: [
          [0, pitch * 2.2],
          [0.022, pitch],
        ],
        volume: [
          [0, force],
          [0.06, 0],
        ],
      });
      studio.noise({
        at,
        volume: [
          [0, 0.8 * force],
          [0.022, 0],
        ],
        into: studio.filter("bandpass", 2300, 0.9),
      });
    }
  },
};

/** Six! Three short notes upwards, the last one a bit too proud. */
export const highNumber: SoundDesign = {
  name: "high number",
  seconds: 0.55,
  level: "ACTION",
  build(studio) {
    for (const [at, note, seconds] of [
      [0, 57, 0.08],
      [0.1, 61, 0.08],
      [0.2, 64, 0.24],
    ] as const) {
      blowHorn(studio, { at, pitch: frequencyOf(note), seconds, volume: 0.6 });
    }
  },
};

/** A horn that has given up. */
export const lowNumber: SoundDesign = {
  name: "low number",
  seconds: 0.7,
  level: "ACTION",
  build(studio) {
    blowHorn(studio, { pitch: frequencyOf(53), seconds: 0.14, volume: 0.6 });
    blowHorn(studio, {
      at: 0.18,
      pitch: [
        [0, frequencyOf(50)],
        [0.36, frequencyOf(46)],
      ],
      seconds: 0.36,
      volume: 0.6,
    });
  },
};

/** The same thing twice, and somebody blinks. */
export const sameNumber: SoundDesign = {
  name: "same number twice",
  seconds: 0.75,
  level: "ACTION",
  build(studio) {
    for (const at of [0.16, 0.42]) {
      studio.strike(materials.wood, { at: at - 0.16, pitch: 560, force: 0.9 });
      studio.strike(materials.wood, { at: at - 0.08, pitch: 560, force: 0.9 });
    }
    studio.strike(materials.bell, {
      at: 0.52,
      pitch: 880,
      force: 0.5,
      ringing: 0.15,
    });
  },
};
