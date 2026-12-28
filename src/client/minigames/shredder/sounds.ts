import {
  type Belt,
  type BeltItem,
  shredder,
} from "../../../shared/minigames/shredder.ts";
import { hasFallen } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import {
  hasPassed,
  type MinigameSounds,
  trackMusic,
} from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** One round of the belt. Everything in it repeats itself this often. */
const beltSeconds = 2;

/** Rubber on rollers, and one of them has not seen any grease for years. */
const beltRuns: SoundDesign = {
  name: "Häcksler belt",
  seconds: beltSeconds,
  level: "BACKGROUND",
  isLoop: true,
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.5],
        [studio.seconds, 0.5],
      ],
      into: studio.flutter(8, 0.6, studio.filter("lowpass", 700, 0.8)),
    });
    for (let roller = 0; roller < studio.seconds * 8; roller++) {
      studio.strike(roller % 4 === 0 ? materials.iron : materials.wood, {
        at: roller / 8,
        pitch: roller % 4 === 0 ? 520 : 240 + (roller % 2) * 45,
        force: roller % 4 === 0 ? 0.35 : 0.5,
        ringing: 0.4,
      });
    }
    studio.tone({
      pitch: 110,
      shape: "sawtooth",
      volume: [
        [0, 0.22],
        [studio.seconds, 0.22],
      ],
      into: studio.filter("lowpass", 600, 1),
    });
  },
};

/** Two drums full of teeth that turn towards each other. */
const bladesTurn: SoundDesign = {
  name: "Häcksler blades",
  seconds: beltSeconds,
  level: "BACKGROUND",
  isLoop: true,
  build(studio) {
    const steady = (volume: number) =>
      [
        [0, volume],
        [studio.seconds, volume],
      ] as const;
    // Every row of teeth cuts the air once.
    const chop = studio.flutter(12, 0.95, studio.output, "sawtooth");
    studio.noise({
      volume: steady(1.4),
      into: studio.filter("bandpass", 950, 0.9, chop),
    });
    studio.noise({
      volume: steady(1.2),
      into: studio.filter("bandpass", 3600, 3, chop),
    });
    for (const [pitch, volume] of [
      [73.5, 0.12],
      [147.5, 0.1],
      [221, 0.08],
    ] as const) {
      studio.tone({
        pitch,
        shape: "sawtooth",
        volume: steady(volume),
        into: studio.dirt(3, studio.filter("lowpass", 900)),
      });
    }
  },
};

/** Something heavy is dropped on the belt, where nobody sees who does it. */
const crateArrives: SoundDesign = {
  name: "Häcksler crate arrives",
  seconds: 0.34,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 165, force: 1 });
    studio.strike(materials.wood, { at: 0.055, pitch: 215, force: 0.6 });
    studio.strike(materials.body, { pitch: 95, force: 0.8 });
  },
};

const barrelArrives: SoundDesign = {
  name: "Häcksler barrel arrives",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 118, force: 0.9 });
    studio.strike(materials.barrel, { at: 0.12, pitch: 124, force: 0.5 });
    studio.strike(materials.barrel, { at: 0.2, pitch: 121, force: 0.3 });
  },
};

/** Boards that were nailed together to last. */
const crateCrushed: SoundDesign = {
  name: "Häcksler crate is crushed",
  seconds: 0.62,
  level: "ACTION",
  build(studio) {
    for (let splinter = 0; splinter < 22; splinter++) {
      const at = splinter * 0.021 + studio.between(0, 0.02);
      studio.strike(materials.wood, {
        at,
        pitch: studio.between(280, 950),
        force: studio.between(0.4, 1) * (1 - at / 0.7),
        ringing: 0.35,
      });
    }
    studio.noise({
      volume: [
        [0, 0.9],
        [0.35, 0.5],
        [0.58, 0],
      ],
      into: studio.flutter(
        37,
        0.95,
        studio.filter("bandpass", 1700, 0.7),
        "square",
      ),
    });
  },
};

/** Sheet metal folds, and complains about it. */
const barrelCrushed: SoundDesign = {
  name: "Häcksler barrel is crushed",
  seconds: 0.75,
  level: "ACTION",
  build(studio) {
    for (const [at, pitch] of [
      [0, 230],
      [0.09, 310],
      [0.2, 265],
      [0.33, 390],
    ] as const) {
      studio.strike(materials.sheet, { at, pitch, force: 0.9, ringing: 0.45 });
    }
    studio.tone({
      pitch: [
        [0, 520],
        [0.2, 760],
        [0.5, 410],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.05],
        [0.08, 0.35],
        [0.45, 0.2],
        [0.55, 0],
      ],
      into: studio.flutter(
        [
          [0, 60],
          [0.55, 33],
        ],
        0.9,
        studio.filter("bandpass", 1500, 1),
      ),
    });
  },
};

/** Salad. Crisp at first, then juicy, and then the machine burps. */
const shredded: SoundDesign = {
  name: "Häcksler makes salad",
  seconds: 1.15,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    // Crisp leaves and stalks, torn into ever smaller pieces.
    for (let bite = 0; bite < 13; bite++) {
      const at = bite * 0.038;
      studio.noise({
        at,
        volume: [
          [0, 2.6 - bite * 0.1],
          [studio.between(0.018, 0.034), 0],
        ],
        into: studio.filter("bandpass", studio.between(1500, 4200), 1.6),
      });
    }
    // Everything that is not a leaf.
    for (let drop = 0; drop < 9; drop++) {
      const pitch = studio.between(170, 360);
      studio.tone({
        at: 0.1 + drop * 0.052 + studio.between(0, 0.02),
        pitch: [
          [0, pitch],
          [0.05, pitch * 2.3],
        ],
        volume: [
          [0, 0.05],
          [0.012, 0.5],
          [0.06, 0],
        ],
      });
    }
    studio.tone({
      pitch: [
        [0, 78],
        [0.4, 58],
        [0.62, 92],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.3],
        [0.06, 1],
        [0.5, 0.8],
        [0.66, 0],
      ],
      into: studio.flutter(
        27,
        0.8,
        studio.dirt(7, studio.filter("lowpass", 1300, 0.8, studio.fader(0.2))),
        "square",
      ),
    });
    studio.tone({
      at: 0.78,
      pitch: [
        [0, 88],
        [0.1, 122],
        [0.28, 70],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.05],
        [0.05, 0.5],
        [0.2, 0.4],
        [0.3, 0],
      ],
      into: studio.flutter(24, 0.95, studio.filter("lowpass", 750, 2.5)),
    });
  },
};

/** The motor runs out, and somebody is still in one piece. */
const beltStops: SoundDesign = {
  name: "Häcksler stops",
  seconds: 1.1,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.iron, { pitch: 300, force: 0.9 });
    studio.tone({
      pitch: [
        [0, 230],
        [1, 42],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.6],
        [0.5, 0.4],
        [1.05, 0],
      ],
      into: studio.flutter(
        [
          [0, 14],
          [1, 2],
        ],
        0.7,
        studio.filter("lowpass", 1300, 1),
      ),
    });
  },
};

const arrivals = { CRATE: crateArrives, BARREL: barrelArrives } as const;
const crushes = { CRATE: crateCrushed, BARREL: barrelCrushed } as const;

/** In meters per second, how fast the belt is as it was recorded. */
const recordedSpeed = 4.2;
/** Here the blades get hold of something. */
const teethZ = -shredder.halfDepth;
/** The steps of the gang have to stand out from it. */
const machineVolume = 0.75;
/** At first, the machine only takes a breath. */
const spinUpSteps = 20;

/** What the machine does. Follows the belt, like everything that is to be seen. */
export function createShredderSounds(belt: Belt): MinigameSounds {
  const findPan = (x: number) => panOf(x, belt.halfWidth + 1);
  const findNew = (after: readonly BeltItem[], before: readonly BeltItem[]) =>
    after.filter(({ id }) => before.every((other) => other.id !== id));
  const listCrushed = (items: readonly BeltItem[]) =>
    items.filter(({ z, halfDepth }) => z - halfDepth < teethZ);

  return {
    designs: [
      beltRuns,
      bladesTurn,
      ...Object.values(arrivals),
      ...Object.values(crushes),
      shredded,
      beltStops,
    ],
    music: trackMusic,

    play(speaker, { now, before, own }) {
      for (const [position, pawn] of now.pawns.entries()) {
        const last = before.pawns[position];
        if (!last || !hasFallen(pawn) || hasFallen(last)) continue;
        speaker.play(shredded, { pan: findPan(last.x) });
      }
      const { step } = now;
      if (hasPassed(belt.stopsAt, before.step, step)) speaker.play(beltStops);
      if (step === 0 || step >= belt.stopsAt) return;

      const speed = belt.speedAt(Math.ceil(step)) / recordedSpeed;
      const volume = machineVolume * Math.min(1, step / spinUpSteps);
      speaker.keep(beltRuns, { pitch: speed, volume });
      // The closer the blades, the louder.
      const ownZ = now.pawns[own]?.z ?? 0;
      const danger = (shredder.halfDepth - ownZ) / (2 * shredder.halfDepth);
      speaker.keep(bladesTurn, {
        pitch: 0.7 + 0.3 * speed,
        volume: volume * (0.45 + 1.1 * Math.min(1, Math.max(0, danger)) ** 2),
      });

      const items = belt.itemsAt(step);
      const lastItems = belt.itemsAt(before.step);
      for (const { kind, x } of findNew(items, lastItems)) {
        speaker.play(arrivals[kind], { pan: findPan(x), volume: 0.5 });
      }
      for (const { kind, x } of findNew(
        listCrushed(items),
        listCrushed(lastItems),
      )) {
        speaker.play(crushes[kind], { pan: findPan(x), volume: 0.8 });
      }
    },
  };
}
