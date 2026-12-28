import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { tick } from "../../sound/effects/house.ts";
import { knife, type Look, type OnionWatch } from "./onion-watch.ts";

/** Everybody presses to this one, so it has to be there without any delay. */
const knifeCuts: SoundDesign = {
  name: "Zwiebeltränen cut",
  seconds: 0.32,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    const board = studio.dirt(6, studio.filter("lowpass", 2400));
    studio.tone({
      pitch: [
        [0, 330],
        [0.05, 170],
        [0.24, 120],
      ],
      volume: [
        [0, 1],
        [0.08, 0.7],
        [0.26, 0],
      ],
      into: board,
    });
    studio.strike(materials.wood, { pitch: 215, force: 0.7 });
    studio.strike(materials.sheet, { pitch: 480, force: 0.4, ringing: 0.3 });
    // The onion itself. It is fresh, so it crunches.
    studio.noise({
      volume: [
        [0, 0.8],
        [0.09, 0],
      ],
      into: studio.flutter(70, 0.7, studio.filter("bandpass", 2600, 0.8)),
    });
  },
};

/** The knife on its way down. It ends exactly where the cut begins. */
const knifeFalls: SoundDesign = {
  name: "Zwiebeltränen knife falls",
  seconds: 0.18,
  level: "DETAIL",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.3],
        [0.15, 1],
        [0.17, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 1100],
          [0.16, 3400],
        ],
        2,
      ),
    });
  },
};

/** Somebody winds it up again, one tooth after the other. */
const knifeRises: SoundDesign = {
  name: "Zwiebeltränen knife rises",
  seconds: 0.26,
  level: "DETAIL",
  build(studio) {
    for (let tooth = 0; tooth < 6; tooth++) {
      studio.strike(materials.iron, {
        at: tooth * 0.038,
        pitch: 900 + tooth * 70,
        force: 0.5 + 0.05 * tooth,
        ringing: 0.08,
      });
    }
  },
};

/** The same with a lot more in it, twice. */
const snivels: SoundDesign = {
  name: "Zwiebeltränen snivel",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    for (const [at, volume] of [
      [0, 0.8],
      [0.21, 1],
    ] as const) {
      const nose = studio.filter("bandpass", 1500, 1.3);
      studio.noise({
        at,
        volume: [
          [0, 0.3 * volume],
          [0.07, volume],
          [0.2, 0],
        ],
        into: studio.flutter(31, 0.8, nose),
      });
    }
  },
};

/** A face that is suddenly calm again. Somebody is good at this. */
const breathesOut: SoundDesign = {
  name: "Zwiebeltränen relief",
  seconds: 0.42,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.4],
        [0.06, 1],
        [0.38, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 1700],
          [0.36, 650],
        ],
        1.1,
      ),
    });
  },
};

/** Two lids like two shutters. */
const eyesShut: SoundDesign = {
  name: "Zwiebeltränen eyes shut",
  seconds: 0.4,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    for (const [at, pitch] of [
      [0, 330],
      [0.055, 290],
    ] as const) {
      studio.strike(materials.sheet, { at, pitch, force: 0.8, ringing: 0.25 });
      studio.strike(materials.wood, { at, pitch: pitch * 0.8, force: 1 });
    }
  },
};

/** Now everything has to go. */
const bawls: SoundDesign = {
  name: "Zwiebeltränen bawling",
  seconds: 1.15,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    // More like a siren with a cold than like a voice.
    for (const [at, pitch, seconds] of [
      [0, 520, 0.6],
      [0.66, 440, 0.42],
    ] as const) {
      studio.tone({
        at,
        pitch: [
          [0, pitch * 0.8],
          [0.1, pitch * 1.25],
          [seconds, pitch * 0.75],
        ],
        shape: "sawtooth",
        volume: [
          [0, 0.3],
          [0.05, 1],
          [seconds * 0.7, 0.8],
          [seconds, 0],
        ],
        vibrato: { perSecond: 8, depth: 0.05 },
        into: studio.filter("bandpass", 1150, 0.9),
      });
    }
  },
};

/** A fountain on both sides of the nose. */
const tearsRun: SoundDesign = {
  name: "Zwiebeltränen fountain",
  seconds: 1.2,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    const water = studio.filter("bandpass", 2100, 0.7);
    studio.noise({
      volume: [
        [0, 0.5],
        [studio.seconds, 0.5],
      ],
      into: studio.flutter(13, 0.4, water),
    });
    for (let drop = 0; drop < studio.seconds * 15; drop++) {
      const pitch = studio.between(700, 1500);
      studio.tone({
        at: drop / 15,
        pitch: [
          [0, pitch],
          [0.04, pitch * 1.6],
        ],
        volume: [
          [0, 0],
          [0.006, studio.between(0.2, 0.5)],
          [0.05, 0],
        ],
      });
    }
  },
};

/** They stand on the left and on the right. */
const pans = [-0.45, 0.45] as const;
/** How often it ticks while the ring closes, the knife is the last one. */
const beats = 3;

/**
 * Only what everybody sees. The ticks count along with the ring, so that the
 * knife comes exactly when somebody who hears them expects it.
 */
export function createOnionTearsSounds(watch: OnionWatch): MinigameSounds {
  let looks: Look[] = [0, 0];

  return {
    designs: [
      tick,
      knifeCuts,
      knifeFalls,
      knifeRises,
      snivels,
      breathesOut,
      eyesShut,
      bawls,
      tearsRun,
    ],
    // The knife is all the rhythm that anybody needs.
    music: "SILENCE",

    play(speaker, { now, before }) {
      if (now.phase !== "PLAYING") return;
      const { cut, result } = watch.findSlice(now);
      const isAt = (step: number) =>
        hasPassed(step, before.seenStep, now.seenStep);
      const { ringAt, cutAt } = cut;
      for (let beat = 0; beat < beats; beat++) {
        const at = ringAt + ((cutAt - ringAt) * beat) / beats;
        if (isAt(at)) speaker.play(tick, { pitch: 1 + 0.12 * beat });
      }
      if (isAt(cutAt - knife.fallSteps)) speaker.play(knifeFalls);
      if (isAt(cutAt)) speaker.play(knifeCuts);
      if (isAt(cutAt + knife.restSteps)) speaker.play(knifeRises);

      for (const [position, pan] of pans.entries()) {
        const seat = position === 0 ? 0 : 1;
        const [look, last] = [watch.findLook(seat, now), looks[seat] ?? 0];
        looks = looks.with(seat, look);
        if (look === "WEEPING") speaker.keep(tearsRun, { pan, voice: seat });
        if (look === last) continue;
        if (look === "WEEPING") speaker.play(bawls, { pan });
        else if (look === "SHUT") speaker.play(eyesShut, { pan });
        else if (last !== "SHUT") continue;
        // Whoever opens their eyes again was brave enough, or was not.
        else if (result?.endings[seat] === "BRAVE") {
          speaker.play(breathesOut, { pan });
        } else speaker.play(snivels, { pan });
      }
    },
  };
}
