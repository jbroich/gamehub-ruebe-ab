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
