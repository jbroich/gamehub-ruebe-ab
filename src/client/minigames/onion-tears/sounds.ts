import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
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

/** Up the nose with it, and nobody has seen anything. */
const sniffs: SoundDesign = {
  name: "Zwiebeltränen sniff",
  seconds: 0.28,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.4],
        [0.09, 1],
        [0.24, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 1300],
          [0.22, 2900],
        ],
        1.6,
      ),
    });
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

/** The lip trembles already. */
const whimpers: SoundDesign = {
  name: "Zwiebeltränen whimper",
  seconds: 0.62,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 610],
        [0.15, 760],
        [0.55, 540],
      ],
      shape: "triangle",
      volume: [
        [0, 0.2],
        [0.06, 1],
        [0.4, 0.8],
        [0.58, 0],
      ],
      into: studio.flutter(11, 0.8, studio.filter("lowpass", 2600)),
    });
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

/** Out of the box, and it will not come back. */
const tissueGoes: SoundDesign = {
  name: "Zwiebeltränen tissue",
  seconds: 0.4,
  level: "EVENT",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.6],
        [0.1, 1],
        [0.2, 0.15],
        [0.24, 0.7],
        [0.36, 0],
      ],
      into: studio.flutter(47, 0.6, studio.filter("bandpass", 3200, 0.6)),
    });
    studio.strike(materials.bone, { at: 0.2, pitch: 560, force: 0.5 });
  },
};

/** How it sounds once a face looks like this. */
const stageSounds = [undefined, sniffs, snivels, whimpers] as const;
/** They stand on the left and on the right. */
const pans = [-0.45, 0.45] as const;

/**
 * Only what everybody sees: the knife, both faces and the tissues. Whether the
 * player of this page was in time with the knife, only the page shows. Whoever
 * sits next to them would hear it as well, and know what the calm face is worth.
 */
export function createOnionTearsSounds(watch: OnionWatch): MinigameSounds {
  let looks: Look[] = [0, 0];
  /** Which onion they were staring at, by its first cut. */
  let onionAt: number | undefined;
  let tissues: readonly number[] | undefined;

  return {
    designs: [
      knifeCuts,
      knifeFalls,
      knifeRises,
      sniffs,
      snivels,
      whimpers,
      breathesOut,
      eyesShut,
      bawls,
      tearsRun,
      tissueGoes,
    ],
    // The knife is all the rhythm that anybody needs.
    music: "SILENCE",

    play(speaker, { now, before }) {
      if (now.phase !== "PLAYING") return;
      const { cuts, result } = watch.findOnion(now);
      for (const cut of result ? result.cuts : cuts) {
        const isAt = (step: number) => hasPassed(step, before.step, now.step);
        const riseAt = cut + knife.restSteps;
        if (isAt(cut - knife.fallSteps)) speaker.play(knifeFalls);
        if (isAt(cut)) speaker.play(knifeCuts);
        if (isAt(riseAt) && !result) speaker.play(knifeRises);
      }

      const isSameOnion = cuts[0] === onionAt;
      onionAt = cuts[0];
      const left = watch.readTissues(now);
      for (const [position, pan] of pans.entries()) {
        const seat = position === 0 ? 0 : 1;
        const [look, last] = [watch.findLook(seat, now), looks[seat] ?? 0];
        looks = looks.with(seat, look);
        if (look === "WEEPING") speaker.keep(tearsRun, { pan, voice: seat });
        if (look !== last) {
          if (look === "WEEPING") speaker.play(bawls, { pan });
          else if (look === "SHUT") speaker.play(eyesShut, { pan });
          // Between two onions, faces only recover from the one before.
          else if (typeof last === "number" && isSameOnion) {
            const worse = look > last ? stageSounds[look] : undefined;
            if (worse) speaker.play(worse, { pan });
            else if (look === 0) speaker.play(breathesOut, { pan });
          }
        }
        const lost = (tissues?.[seat] ?? left[seat]) - left[seat];
        for (let tissue = 0; tissue < lost; tissue++) {
          speaker.play(tissueGoes, {
            pan,
            delay: 0.35 + 0.22 * tissue,
            pitch: 1 + 0.12 * tissue,
          });
        }
      }
      tissues = left;
    },
  };
}
