import type { SoundDesign } from "../design.ts";
import { materials } from "../materials.ts";

// Belts and what lies on them. Several minigames take place on one.

/** One round of the belt. Everything in it repeats itself this often. */
const beltSeconds = 2;

/** Rubber on rollers, and one of them has not seen any grease for years. */
export const beltRuns: SoundDesign = {
  name: "conveyor belt",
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

/** Something heavy is dropped on a belt. */
export const crateLands: SoundDesign = {
  name: "crate lands",
  seconds: 0.34,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 165, force: 1 });
    studio.strike(materials.wood, { at: 0.055, pitch: 215, force: 0.6 });
    studio.strike(materials.body, { pitch: 95, force: 0.8 });
  },
};

export const barrelLands: SoundDesign = {
  name: "barrel lands",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 118, force: 0.9 });
    studio.strike(materials.barrel, { at: 0.12, pitch: 124, force: 0.5 });
    studio.strike(materials.barrel, { at: 0.2, pitch: 121, force: 0.3 });
  },
};

/** So heavy that nobody asks whether it still works. */
export const fridgeLands: SoundDesign = {
  name: "fridge lands",
  seconds: 0.8,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 215, force: 1, ringing: 0.6 });
    studio.strike(materials.barrel, { pitch: 82, force: 1, ringing: 0.7 });
    studio.strike(materials.wood, { pitch: 160, force: 1 });
    // The bottles inside did not make it.
    for (const [at, pitch] of [
      [0.07, 1900],
      [0.12, 2500],
      [0.2, 1650],
      [0.31, 2850],
    ] as const) {
      studio.strike(materials.glass, { at, pitch, force: 0.45 });
    }
  },
};

/** The motor runs out. */
export const beltStops: SoundDesign = {
  name: "belt stops",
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

/** In meters per second, how fast the belt is as it was recorded. */
export const recordedBeltSpeed = 4.2;
