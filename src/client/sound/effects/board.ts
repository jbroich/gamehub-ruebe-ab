import type { SoundDesign } from "../design.ts";
import { materials } from "../materials.ts";
import { blowHorn, squeezeAccordion } from "../players.ts";
import { type Curve, frequencyOf, type Studio } from "../studio.ts";

/** Air that something large pushes aside. */
function rush(
  studio: Studio,
  options: {
    readonly at?: number;
    readonly seconds: number;
    readonly pitch: Curve;
    readonly volume?: number;
    /** Where it is loudest, as a share of its length. */
    readonly peak?: number;
  },
): void {
  const { at = 0, seconds, pitch, volume = 1, peak = 0.4 } = options;
  const shifted: Curve =
    typeof pitch === "number"
      ? pitch
      : pitch.map(([time, value]) => [at + time, value]);
  studio.noise({
    at,
    volume: [
      [0, 0.02 * volume],
      [seconds * peak, volume],
      [seconds, 0],
    ],
    into: studio.filter("bandpass", shifted, 1.2),
  });
}

/** Somebody else has the turn: a knuckle on a barrel, nothing to worry about. */
export const otherTurn: SoundDesign = {
  name: "turn of somebody else",
  seconds: 0.35,
  level: "DETAIL",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 165, force: 0.5, ringing: 0.6 });
    studio.strike(materials.wood, { at: 0.1, pitch: 330, force: 0.45 });
  },
};

/** The own turn: two knocks on the crate you are sleeping on, and a horn. */
export const ownTurn: SoundDesign = {
  name: "your turn",
  seconds: 0.85,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.wood, { pitch: 290, force: 1 });
    studio.strike(materials.wood, { at: 0.13, pitch: 290, force: 1 });
    studio.strike(materials.barrel, { at: 0.26, pitch: 98, force: 0.9 });
    for (const [note, volume] of [
      [57, 0.5],
      [64, 0.45],
      [69, 0.4],
    ] as const) {
      const pitch = frequencyOf(note);
      blowHorn(studio, { at: 0.26, pitch, seconds: 0.36, volume });
    }
  },
};

/** One die touches the ground. The scene says when, every bounce is softer. */
export const dieHit: SoundDesign = {
  name: "die",
  seconds: 0.16,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.bone, { pitch: 860, force: 1, ringing: 1.3 });
    studio.strike(materials.wood, { pitch: 255, force: 0.9, ringing: 0.8 });
    studio.strike(materials.bone, { at: 0.017, pitch: 1240, force: 0.4 });
  },
};

/** The chosen die is snatched up. */
export const diePicked: SoundDesign = {
  name: "die is picked",
  seconds: 0.34,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.bone, { pitch: 980, ringing: 1.4 });
    studio.strike(materials.wood, { pitch: 390, force: 0.9 });
    studio.strike(materials.bone, { at: 0.055, pitch: 1310, force: 0.6 });
    rush(studio, {
      at: 0.03,
      seconds: 0.28,
      volume: 0.6,
      peak: 0.3,
      pitch: [
        [0, 700],
        [0.25, 2800],
      ],
    });
  },
};

/** The other die flies off and is never seen again. */
export const dieRejected: SoundDesign = {
  name: "die flies away",
  seconds: 0.55,
  level: "DETAIL",
  build(studio) {
    rush(studio, {
      seconds: 0.36,
      peak: 0.25,
      pitch: [
        [0, 2400],
        [0.34, 500],
      ],
    });
    for (const [at, force] of [
      [0.37, 0.5],
      [0.43, 0.32],
      [0.47, 0.2],
    ] as const) {
      studio.strike(materials.bone, { at, pitch: 1100, force });
    }
  },
};

/** Bills flutter through the air. */
export const cashFlies: SoundDesign = {
  name: "cash flies",
  seconds: 0.62,
  level: "DETAIL",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.05],
        [0.08, 0.9],
        [0.4, 0.5],
        [0.6, 0],
      ],
      into: studio.flutter(
        [
          [0, 17],
          [0.6, 34],
        ],
        0.95,
        studio.filter("bandpass", 3300, 0.9),
      ),
    });
  },
};

/** A bundle lands in a hand, with some change on top. */
export const cashCaught: SoundDesign = {
  name: "cash is caught",
  seconds: 0.42,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.045, 0],
      ],
      into: studio.filter("bandpass", 1500, 0.7),
    });
    studio.strike(materials.wood, { pitch: 230, force: 0.8, ringing: 0.6 });
    for (const [at, pitch, force] of [
      [0.03, 2950, 0.7],
      [0.075, 3620, 0.8],
      [0.14, 3180, 0.5],
    ] as const) {
      studio.strike(materials.coin, { at, pitch, force, ringing: 1.6 });
    }
  },
};

/**
 * All of it is there: a key of an old cash register is pressed, its bell rings,
 * and the drawer slides open. The bell is a low one, so that it is not shrill.
 */
export const cashRegister: SoundDesign = {
  name: "cash register",
  seconds: 0.95,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    // Ka
    studio.strike(materials.wood, { pitch: 310, force: 0.9, ringing: 0.4 });
    studio.strike(materials.sheet, { pitch: 520, force: 0.4, ringing: 0.12 });
    studio.noise({
      volume: [
        [0, 0.8],
        [0.03, 0],
      ],
      into: studio.filter("bandpass", 1900, 0.8),
    });
    // Ching
    for (const [at, pitch, force] of [
      [0.11, 1174, 1],
      [0.125, 1480, 0.6],
    ] as const) {
      studio.strike(materials.bell, { at, pitch, force, ringing: 0.45 });
    }
    studio.noise({
      at: 0.13,
      volume: [
        [0, 0],
        [0.05, 0.35],
        [0.17, 0],
      ],
      into: studio.filter("bandpass", 1100, 0.6),
    });
    // The drawer is open.
    studio.strike(materials.wood, {
      at: 0.31,
      pitch: 150,
      force: 0.9,
      ringing: 0.5,
    });
  },
};

/** Paying hurts: the bundle is slammed on a counter, one coin rolls away. */
export const cashPaid: SoundDesign = {
  name: "cash is paid",
  seconds: 0.6,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 168, force: 1 });
    studio.noise({
      volume: [
        [0, 0.8],
        [0.06, 0],
      ],
      into: studio.filter("bandpass", 900, 0.6),
    });
    let at = 0.11;
    for (let distance = 0.1; distance > 0.012; distance *= 0.74) {
      studio.strike(materials.coin, {
        at,
        pitch: 2550,
        force: 0.25 + 3 * distance,
        ringing: 0.6,
      });
      at += distance;
    }
  },
};

/** A flag comes down from the sky. */
export const flagFalls: SoundDesign = {
  name: "flag falls",
  seconds: 0.26,
  level: "DETAIL",
  build(studio) {
    rush(studio, {
      seconds: 0.255,
      peak: 0.92,
      pitch: [
        [0, 3200],
        [0.25, 900],
      ],
    });
    studio.tone({
      pitch: [
        [0, 1500],
        [0.25, 520],
      ],
      volume: [
        [0, 0.01],
        [0.22, 0.22],
        [0.255, 0],
      ],
    });
  },
};

/** And sticks. The pole shakes as long as the scene shows it. */
export const flagSticks: SoundDesign = {
  name: "flag sticks",
  seconds: 0.95,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.wood, { pitch: 150, force: 1 });
    studio.strike(materials.iron, { pitch: 410, force: 0.8, ringing: 0.7 });
    studio.tone({
      pitch: [
        [0, 190],
        [0.08, 82],
      ],
      volume: [
        [0, 1],
        [0.16, 0],
      ],
      into: studio.dirt(4, studio.filter("lowpass", 1200)),
    });
    studio.tone({
      at: 0.01,
      pitch: 226,
      shape: "triangle",
      volume: [
        [0, 0.5],
        [0.9, 0],
      ],
      into: studio.flutter(
        [
          [0, 7],
          [0.9, 13],
        ],
        0.9,
      ),
    });
  },
};

/** The flag of the owner is torn out, and it does not go quietly. */
export const flagTorn: SoundDesign = {
  name: "flag is torn out",
  seconds: 0.46,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.6],
        [0.05, 1],
        [0.16, 0],
      ],
      into: studio.flutter(
        [
          [0, 40],
          [0.16, 120],
        ],
        1,
        studio.filter("bandpass", 1900, 0.8),
        "square",
      ),
    });
    studio.strike(materials.iron, { pitch: 520, force: 0.7, ringing: 0.5 });
    rush(studio, {
      at: 0.14,
      seconds: 0.31,
      volume: 0.6,
      peak: 0.3,
      pitch: [
        [0, 700],
        [0.3, 2600],
      ],
    });
  },
};

/** Two horns that enjoy what they see: a turf has a new owner. */
export const takeover: SoundDesign = {
  name: "turf is taken over",
  seconds: 0.95,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    for (const [at, notes, seconds] of [
      [0, [50, 58], 0.14],
      [0.2, [49, 57], 0.14],
      [0.4, [45, 52], 0.42],
    ] as const) {
      for (const note of notes) {
        const pitch = frequencyOf(note);
        blowHorn(studio, { at, pitch, seconds, volume: 0.6 });
      }
    }
    studio.strike(materials.barrel, { at: 0.4, pitch: 88, force: 0.7 });
  },
};

/** One of two who fly past each other. Play it once on every side. */
export const swap: SoundDesign = {
  name: "swap",
  seconds: 1.15,
  level: "EVENT",
  build(studio) {
    rush(studio, {
      seconds: 1.1,
      peak: 0.5,
      pitch: [
        [0, 320],
        [0.55, 2100],
        [1.1, 380],
      ],
    });
    studio.tone({
      pitch: [
        [0, 150],
        [0.55, 520],
        [1.1, 170],
      ],
      shape: "triangle",
      volume: [
        [0, 0.02],
        [0.5, 0.3],
        [1.1, 0],
      ],
      vibrato: { perSecond: 11, depth: 0.03 },
    });
  },
};

/** Somebody heavy comes down from above, onto whatever stands there. */
export const crash: SoundDesign = {
  name: "crash",
  seconds: 0.75,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 240],
        [0.1, 66],
      ],
      volume: [
        [0, 1],
        [0.28, 0],
      ],
      into: studio.dirt(6, studio.filter("lowpass", 1500)),
    });
    for (let board = 0; board < 9; board++) {
      studio.strike(materials.wood, {
        at: board ** 1.4 * 0.017,
        pitch: studio.between(180, 420),
        force: 1 - board * 0.09,
        ringing: 0.8,
      });
    }
    studio.strike(materials.sheet, {
      at: 0.05,
      pitch: 340,
      force: 0.35,
      ringing: 0.5,
    });
  },
};

/** The trap of the market. Its times follow the scene, see `trapTimes`. */
export const forklift: SoundDesign = {
  name: "forklift",
  seconds: 1.45,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    const engine = studio.dirt(3, studio.filter("lowpass", 1500));
    const speed = [
      [0, 46],
      [0.3, 74],
      [0.43, 38],
      [0.58, 40],
      [0.75, 66],
      [1.4, 104],
    ] as const;
    const volume = [
      [0, 0.25],
      [0.36, 0.9],
      [0.5, 0.45],
      [0.62, 0.5],
      [0.85, 0.9],
      [1.42, 0],
    ] as const;
    studio.tone({ pitch: speed, shape: "sawtooth", volume, into: engine });
    studio.tone({
      pitch: speed.map(([time, value]) => [time, value * 2.98] as const),
      shape: "square",
      volume: volume.map(([time, value]) => [time, value * 0.35] as const),
      into: studio.flutter(23, 0.7, engine),
    });
    // It honks, but only once it is too late.
    for (const at of [0.17, 0.27]) {
      for (const pitch of [415, 523]) {
        studio.tone({
          at,
          pitch,
          shape: "square",
          volume: [
            [0, 0.01],
            [0.008, 0.16],
            [0.06, 0.14],
            [0.075, 0],
          ],
        });
      }
    }
    // The brakes, the forks and the load.
    studio.tone({
      at: 0.34,
      pitch: [
        [0, 1900],
        [0.09, 1650],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.01],
        [0.03, 0.13],
        [0.1, 0],
      ],
    });
    studio.strike(materials.iron, { at: 0.44, pitch: 330, force: 1 });
    studio.strike(materials.sheet, {
      at: 0.57,
      pitch: 250,
      force: 0.8,
      ringing: 0.5,
    });
  },
};

/** The trap everywhere else: the pad opens and swallows whoever stands on it. */
export const trapdoor: SoundDesign = {
  name: "trapdoor",
  seconds: 1.45,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    // Rusty hinges
    studio.tone({
      pitch: [
        [0, 210],
        [0.12, 330],
        [0.2, 260],
        [0.36, 470],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.2],
        [0.1, 1.6],
        [0.33, 1.3],
        [0.38, 0],
      ],
      into: studio.flutter(
        [
          [0, 28],
          [0.36, 64],
        ],
        0.9,
        studio.filter("bandpass", 1300, 1.5),
      ),
    });
    studio.strike(materials.iron, { at: 0.36, pitch: 300, force: 0.9 });
    studio.strike(materials.sheet, { at: 0.37, pitch: 230, force: 0.5 });
    // Down it goes, round and round.
    studio.tone({
      at: 0.43,
      pitch: [
        [0, 620],
        [0.95, 88],
      ],
      shape: "triangle",
      volume: [
        [0, 0.05],
        [0.08, 0.8],
        [0.95, 0],
      ],
      vibrato: { perSecond: 9, depth: 0.07 },
    });
    rush(studio, {
      at: 0.43,
      seconds: 0.95,
      volume: 0.8,
      peak: 0.35,
      pitch: [
        [0, 1800],
        [0.95, 260],
      ],
    });
  },
};

/** Up again somewhere else, as if the street had something in its throat. */
export const spitOut: SoundDesign = {
  name: "spat out",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 95],
        [0.07, 330],
        [0.13, 210],
      ],
      volume: [
        [0, 0.3],
        [0.05, 1],
        [0.16, 0],
      ],
      into: studio.dirt(4),
    });
    rush(studio, {
      at: 0.05,
      seconds: 0.42,
      volume: 0.6,
      peak: 0.15,
      pitch: [
        [0, 700],
        [0.4, 2300],
      ],
    });
  },
};

/** Wind around somebody who falls from quite high up. */
export const plunge: SoundDesign = {
  name: "plunge",
  seconds: 0.48,
  level: "ACTION",
  build(studio) {
    rush(studio, {
      seconds: 0.475,
      peak: 0.93,
      pitch: [
        [0, 2600],
        [0.47, 480],
      ],
    });
  },
};

/** Two fists and a growl: somebody wants trouble. */
export const duelStarts: SoundDesign = {
  name: "duel starts",
  seconds: 1.25,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    for (const at of [0, 0.19]) {
      studio.tone({
        at,
        pitch: [
          [0, 260],
          [0.07, 84],
        ],
        volume: [
          [0, 1],
          [0.17, 0],
        ],
        into: studio.dirt(7, studio.filter("lowpass", 1700)),
      });
      studio.noise({
        at,
        volume: [
          [0, 0.8],
          [0.045, 0],
        ],
        into: studio.filter("bandpass", 1500, 0.7),
      });
    }
    // As close to each other as notes can be without agreeing.
    for (const note of [38, 45, 50, 51]) {
      const pitch = frequencyOf(note);
      blowHorn(studio, { at: 0.38, pitch, seconds: 0.68, volume: 0.42 });
    }
    studio.strike(materials.sheet, { at: 0.38, pitch: 215, force: 0.8 });
  },
};

/** Kresse needs everybody: her megaphone whistles before it works. */
export const assembly: SoundDesign = {
  name: "everybody line up",
  seconds: 0.95,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.bone, { pitch: 1300, force: 0.6 });
    const megaphone = studio.filter(
      "bandpass",
      1500,
      1.1,
      studio.filter("highpass", 500),
    );
    const overdriven = studio.dirt(6, megaphone);
    studio.tone({
      at: 0.03,
      pitch: [
        [0, 1250],
        [0.13, 2050],
        [0.2, 1980],
      ],
      volume: [
        [0, 0.02],
        [0.12, 0.35],
        [0.2, 0],
      ],
      into: megaphone,
    });
    for (const [at, pitch] of [
      [0.26, 440],
      [0.38, 554],
      [0.5, 440],
      [0.62, 554],
    ] as const) {
      studio.tone({
        at,
        pitch: [
          [0, pitch * 0.93],
          [0.03, pitch],
        ],
        shape: "square",
        volume: [
          [0, 0.03],
          [0.012, 0.6],
          [0.09, 0.5],
          [0.115, 0],
        ],
        into: overdriven,
      });
    }
    studio.strike(materials.barrel, { at: 0.26, pitch: 110, force: 0.8 });
    studio.strike(materials.barrel, { at: 0.5, pitch: 110, force: 1 });
  },
};

/** The gang does not clap. It pounds on whatever is there. */
export const pounding: SoundDesign = {
  name: "pounding on crates",
  seconds: 1.35,
  level: "EVENT",
  build(studio) {
    // Everybody has a rhythm of their own.
    for (const [first, distance, pitch] of [
      [0, 0.145, 210],
      [0.05, 0.163, 265],
      [0.09, 0.137, 172],
      [0.02, 0.181, 330],
    ] as const) {
      for (let at = first; at < 1.15; at += distance) {
        studio.strike(at % 0.3 < 0.1 ? materials.barrel : materials.wood, {
          at: at + studio.between(0, 0.02),
          pitch: pitch * studio.between(0.96, 1.04),
          force: studio.between(0.5, 0.9) * (1 - at / 1.6),
          ringing: 0.6,
        });
      }
    }
  },
};

/** Nobody won anything: the accordion exhales. */
export const letdown: SoundDesign = {
  name: "letdown",
  seconds: 0.85,
  level: "EVENT",
  build(studio) {
    for (const note of [53, 56, 59]) {
      const pitch = frequencyOf(note);
      squeezeAccordion(studio, {
        pitch: [
          [0, pitch],
          [0.18, pitch],
          [0.72, pitch * 0.84],
        ],
        seconds: 0.72,
        volume: 0.8,
        isRunningOut: true,
      });
    }
  },
};

/** Payday: a bucket of change is emptied onto a sheet of metal. */
export const payday: SoundDesign = {
  name: "payday",
  seconds: 1.7,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.barrel, { pitch: 92, force: 1 });
    for (const note of [50, 57, 62, 69]) {
      const pitch = frequencyOf(note);
      blowHorn(studio, { pitch, seconds: 0.2, volume: 0.4 });
    }
    for (let coin = 0; coin < 46; coin++) {
      const share = coin / 46;
      const at = 0.1 + 1.35 * share ** 1.5 + studio.between(0, 0.03);
      const onSheet = coin % 4 === 0;
      studio.strike(onSheet ? materials.sheet : materials.coin, {
        at,
        pitch: onSheet ? studio.between(420, 700) : studio.between(2300, 4300),
        force: studio.between(0.35, 0.75) * (1 - 0.6 * share),
        ringing: onSheet ? 0.25 : 1.1,
      });
    }
  },
};

/** The figure could have done something, but only shrugs. */
export const shrug: SoundDesign = {
  name: "shrug",
  seconds: 0.4,
  level: "DETAIL",
  build(studio) {
    rush(studio, {
      seconds: 0.33,
      peak: 0.3,
      pitch: [
        [0, 900],
        [0.32, 420],
      ],
    });
    squeezeAccordion(studio, {
      at: 0.02,
      pitch: [
        [0, 196],
        [0.25, 165],
      ],
      seconds: 0.24,
      volume: 0.3,
      isRunningOut: true,
    });
  },
};

/** Too expensive: an empty barrel, twice. */
export const denied: SoundDesign = {
  name: "too expensive",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 148, force: 0.9, ringing: 0.5 });
    studio.strike(materials.wood, { pitch: 250, force: 0.7 });
    studio.strike(materials.barrel, { at: 0.15, pitch: 112, ringing: 0.7 });
    studio.strike(materials.wood, { at: 0.15, pitch: 190, force: 0.7 });
  },
};

/** The own turf still stands: a pat on the pole. */
export const ownTurf: SoundDesign = {
  name: "own turf",
  seconds: 0.5,
  level: "DETAIL",
  build(studio) {
    studio.strike(materials.iron, { pitch: 470, force: 0.5 });
    studio.strike(materials.iron, { at: 0.11, pitch: 470, force: 0.35 });
  },
};

// What the things from the kiosk do. Until there is a recording of them, they
// sound like something similar.

/** One blow on the beams of a watchtower. */
export const towerHammered: SoundDesign = {
  ...flagSticks,
  name: "tower is hammered",
};
/** The padlock is shut. */
export const lockSnaps: SoundDesign = { ...flagSticks, name: "lock snaps" };
/** And open again, but nobody had a key. */
export const lockForced: SoundDesign = { ...flagTorn, name: "crowbar" };
/** A whole bucket of paste, in front of somebody else's feet. */
export const glueSpilled: SoundDesign = { ...spitOut, name: "glue is spilled" };
/** A free ride on two wheels. */
export const cartRolls: SoundDesign = { ...swap, name: "cart" };
/** The pot for everybody comes down. */
export const potLands: SoundDesign = { ...crash, name: "pot lands" };
