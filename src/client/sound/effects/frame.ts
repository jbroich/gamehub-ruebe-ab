import type { SoundDesign } from "../design.ts";
import { materials } from "../materials.ts";
import { blowHorn, squeezeAccordion } from "../players.ts";
import { frequencyOf } from "../studio.ts";

/** Three, two, one: somebody beats on a barrel. Gets higher every time. */
export const count: SoundDesign = {
  name: "count",
  seconds: 0.5,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.barrel, { pitch: 132, force: 0.9 });
    studio.strike(materials.wood, { pitch: 330, ringing: 0.6 });
    studio.tone({
      pitch: frequencyOf(62),
      shape: "triangle",
      volume: [
        [0, 0.6],
        [0.35, 0],
      ],
    });
  },
};

/** Los! The shutter flies up, and somebody blows into a horn. */
export const start: SoundDesign = {
  name: "start signal",
  seconds: 0.95,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.sheet, { pitch: 230, force: 0.9, ringing: 0.9 });
    studio.strike(materials.barrel, { pitch: 82, force: 1 });
    for (const note of [50, 57, 62, 66]) {
      blowHorn(studio, {
        at: 0.015,
        pitch: frequencyOf(note),
        seconds: 0.72,
        volume: note === 62 ? 0.55 : 0.42,
      });
    }
  },
};

/** Somebody else is out: a lid falls shut. */
export const out: SoundDesign = {
  name: "somebody is out",
  seconds: 0.6,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 96, force: 0.9, ringing: 0.8 });
    studio.strike(materials.sheet, {
      at: 0.075,
      pitch: 260,
      force: 0.6,
      ringing: 0.6,
    });
    studio.tone({
      at: 0.05,
      pitch: [
        [0, 262],
        [0.45, 98],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.02],
        [0.04, 0.4],
        [0.5, 0],
      ],
      into: studio.filter("lowpass", 900, 1.2),
    });
  },
};

/** The own figure is out: the same lid, and all the air leaves the accordion. */
export const ownExit: SoundDesign = {
  name: "you are out",
  seconds: 1.25,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.barrel, { pitch: 74, force: 1 });
    studio.strike(materials.sheet, { at: 0.08, pitch: 210, ringing: 0.8 });
    for (const [note, volume] of [
      [57, 0.8],
      [60, 0.7],
      [63, 0.7],
    ] as const) {
      const pitch = frequencyOf(note);
      squeezeAccordion(studio, {
        at: 0.12,
        pitch: [
          [0, pitch],
          [0.25, pitch],
          [1.05, pitch * 0.62],
        ],
        seconds: 1.05,
        volume,
        isRunningOut: true,
      });
    }
  },
};

/** Won: short, loud and a bit too proud. */
export const victory: SoundDesign = {
  name: "you won",
  seconds: 1.7,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    const blow = (at: number, notes: readonly number[], seconds: number) => {
      for (const note of notes) {
        blowHorn(studio, {
          at,
          pitch: frequencyOf(note),
          seconds,
          volume: 0.45,
        });
      }
    };
    blow(0, [50, 57, 62], 0.13);
    blow(0.17, [50, 57, 62], 0.1);
    blow(0.32, [55, 62, 67], 0.24);
    blow(0.6, [50, 57, 66, 69], 0.85);
    for (const [at, pitch] of [
      [0, 300],
      [0.17, 300],
      [0.32, 340],
      [0.6, 260],
    ] as const) {
      studio.strike(materials.wood, { at, pitch });
    }
    studio.strike(materials.barrel, { at: 0.6, pitch: 82, force: 1 });
    studio.strike(materials.sheet, { at: 0.6, pitch: 330, force: 0.5 });
  },
};

/** Lost: two notes on the accordion that shrug. */
export const defeat: SoundDesign = {
  name: "you lost",
  seconds: 1.3,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    for (const [at, notes, seconds] of [
      [0, [53, 57, 62], 0.22],
      [0.34, [52, 55, 58], 0.75],
    ] as const) {
      for (const note of notes) {
        squeezeAccordion(studio, {
          at,
          pitch: frequencyOf(note),
          seconds,
          volume: 0.7,
        });
      }
    }
    studio.strike(materials.wood, { at: 0, pitch: 240, force: 0.6 });
    studio.strike(materials.barrel, { at: 0.34, pitch: 98, force: 0.7 });
  },
};

/** Over, for whoever only watched. */
export const finish: SoundDesign = {
  name: "minigame is over",
  seconds: 0.9,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.barrel, { pitch: 88, force: 1 });
    studio.strike(materials.sheet, { pitch: 300, force: 0.6 });
    for (const note of [50, 57, 62]) {
      blowHorn(studio, {
        pitch: frequencyOf(note),
        seconds: 0.5,
        volume: 0.4,
      });
    }
  },
};
