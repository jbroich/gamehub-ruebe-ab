import { materials } from "../materials.ts";
import type { SoundDesign } from "../design.ts";

// What gags sound like, in the minigames into which they fall.

/** Something lands that nobody has asked for. */
export const gagLands: SoundDesign = {
  name: "gag lands",
  seconds: 0.35,
  level: "DETAIL",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 300, force: 0.7, ringing: 0.4 });
    studio.tone({
      pitch: [
        [0, 300],
        [0.1, 110],
      ],
      volume: [
        [0, 0.6],
        [0.16, 0],
      ],
    });
  },
};

/** A spring that has waited for this for years. */
export const gloveShoots: SoundDesign = {
  name: "boxing glove",
  seconds: 0.62,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 150],
        [0.06, 520],
        [0.55, 190],
      ],
      shape: "triangle",
      vibrato: {
        perSecond: 27,
        depth: [
          [0, 10],
          [0.1, 90],
          [0.55, 15],
        ],
      },
      volume: [
        [0, 0.9],
        [0.12, 0.7],
        [0.6, 0],
      ],
    });
    studio.noise({
      at: 0.03,
      volume: [
        [0, 1],
        [0.07, 0],
      ],
      into: studio.filter("bandpass", 1300, 0.7),
    });
    studio.tone({
      at: 0.03,
      pitch: [
        [0, 190],
        [0.12, 60],
      ],
      volume: [
        [0, 1],
        [0.2, 0],
      ],
      into: studio.dirt(6, studio.filter("lowpass", 1800)),
    });
  },
};

/** From now on, everything sounds like that in there. */
export const bucketClangs: SoundDesign = {
  name: "bucket on a head",
  seconds: 0.8,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 410, force: 1, ringing: 1.1 });
    studio.strike(materials.bell, { pitch: 620, force: 0.5, ringing: 0.5 });
    studio.strike(materials.sheet, { at: 0.16, pitch: 350, force: 0.5 });
  },
};

/** Nobody wants to have been it. */
export const beansGoOff: SoundDesign = {
  name: "beans",
  seconds: 0.85,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    const bubbling = studio.flutter(
      31,
      0.85,
      studio.dirt(9, studio.filter("lowpass", 900)),
    );
    studio.tone({
      pitch: [
        [0, 92],
        [0.12, 128],
        [0.4, 84],
        [0.62, 104],
        [0.78, 58],
      ],
      shape: "sawtooth",
      vibrato: { perSecond: 17, depth: 14 },
      volume: [
        [0, 0.2],
        [0.04, 1],
        [0.55, 0.8],
        [0.8, 0],
      ],
      into: bubbling,
    });
    studio.noise({
      volume: [
        [0, 0.1],
        [0.08, 0.35],
        [0.7, 0],
      ],
      into: studio.flutter(31, 0.7, studio.filter("bandpass", 520, 0.8)),
    });
  },
};

/** The tongue is on fire, and everybody may know it. */
export const chiliBurns: SoundDesign = {
  name: "chili",
  seconds: 0.9,
  level: "EVENT",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.05],
        [0.12, 1],
        [0.5, 0.7],
        [0.88, 0],
      ],
      into: studio.flutter(
        19,
        0.4,
        studio.filter(
          "bandpass",
          [
            [0, 500],
            [0.2, 1500],
            [0.85, 620],
          ],
          0.7,
        ),
      ),
    });
  },
};

/** Grows until all the buttons are gone. */
export const giantGrows: SoundDesign = {
  name: "manure",
  seconds: 0.75,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 70],
        [0.5, 230],
        [0.7, 210],
      ],
      shape: "triangle",
      vibrato: { perSecond: 11, depth: 12 },
      volume: [
        [0, 0.1],
        [0.1, 0.9],
        [0.5, 0.8],
        [0.74, 0],
      ],
      into: studio.dirt(4, studio.filter("lowpass", 1400)),
    });
    studio.strike(materials.wood, { at: 0.5, pitch: 120, force: 0.9 });
  },
};
