import {
  beats,
  bowLength,
  type Canal,
  findBench,
  smugglerBoat,
} from "../../../shared/minigames/smuggler-boat.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { smallSplash } from "../../sound/effects/water.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { squeezeAccordion } from "../../sound/players.ts";
import { panOf, type Speaker } from "../../sound/speaker.ts";

/** One oar goes in, and the rowlock complains. */
const oarPulls: SoundDesign = {
  name: "Schmugglerboot oar",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 310, force: 0.7, ringing: 0.6 });
    studio.noise({
      at: 0.02,
      volume: [
        [0, 0.05],
        [0.06, 0.9],
        [0.42, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 700],
          [0.12, 1700],
          [0.42, 800],
        ],
        0.8,
      ),
    });
    studio.tone({
      at: 0.05,
      pitch: [
        [0, 330],
        [0.2, 270],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.02],
        [0.05, 0.16],
        [0.22, 0],
      ],
      into: studio.flutter(31, 0.9, studio.filter("bandpass", 900, 2)),
    });
  },
};

/** Everybody at the same time. That is how it should always sound. */
const crewPulls: SoundDesign = {
  name: "Schmugglerboot whole crew",
  seconds: 0.62,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 205, force: 1 });
    studio.strike(materials.body, { pitch: 120, force: 0.8 });
    studio.noise({
      volume: [
        [0, 0.1],
        [0.08, 1.6],
        [0.55, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 500],
          [0.15, 2200],
          [0.55, 700],
        ],
        0.6,
      ),
    });
  },
};

/** The oar hits the water flat, and the water hits back. */
const oarSlips: SoundDesign = {
  name: "Schmugglerboot slip",
  seconds: 0.32,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 520, force: 0.9, ringing: 0.3 });
    studio.noise({
      volume: [
        [0, 1.2],
        [0.05, 0.4],
        [0.26, 0],
      ],
      into: studio.filter("bandpass", 2600, 1.2),
    });
  },
};

/** Two tons of oak that somebody has to push. */
const gateOpens: SoundDesign = {
  name: "Schmugglerboot gate",
  seconds: 1.9,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 150, force: 1 });
    studio.strike(materials.iron, { at: 0.04, pitch: 380, force: 0.7 });
    studio.tone({
      at: 0.15,
      pitch: [
        [0, 210],
        [0.5, 265],
        [1, 190],
        [1.5, 300],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.02],
        [0.2, 0.5],
        [1.2, 0.4],
        [1.6, 0],
      ],
      into: studio.flutter(
        [
          [0, 17],
          [1.5, 34],
        ],
        0.95,
        studio.filter("bandpass", 1000, 1.4),
      ),
    });
    studio.noise({
      at: 0.2,
      volume: [
        [0, 0.05],
        [0.5, 0.5],
        [1.6, 0],
      ],
      into: studio.filter("bandpass", 1300, 0.6),
    });
  },
};

/** Everybody pulls when it is struck. A barrel, because a drum costs money. */
const drum: SoundDesign = {
  name: "Schmugglerboot drum",
  seconds: 0.55,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 104, force: 1, ringing: 0.6 });
    studio.strike(materials.body, { pitch: 150, force: 0.9 });
    studio.strike(materials.wood, { pitch: 380, force: 0.45, ringing: 0.3 });
  },
};

const lowNote = 146.8;
const squeeze = (name: string, pitches: readonly number[], seconds: number) =>
  ({
    name,
    seconds: seconds + 0.15,
    level: "DETAIL",
    build(studio) {
      for (const pitch of pitches) {
        squeezeAccordion(studio, { pitch, seconds, volume: 0.7 });
      }
    },
  }) satisfies SoundDesign;

/** The song they row to, in three quarters: one drum, two chords. */
const chords = {
  MINOR: squeeze(
    "Schmugglerboot minor",
    [2, 2 * 1.189, 3].map((factor) => lowNote * factor),
    0.16,
  ),
  MAJOR: squeeze(
    "Schmugglerboot major",
    [2, 2 * 1.26, 3].map((factor) => lowNote * factor),
    0.16,
  ),
};
const reed = squeeze("Schmugglerboot reed", [lowNote * 4], 0.3);

interface Bar {
  /** In halftones from the lowest note of the song. */
  readonly root: number;
  readonly kind: keyof typeof chords;
  /** One for each quarter, or nothing. */
  readonly tune: readonly (number | undefined)[];
}

const bar = (root: number, kind: Bar["kind"], ...tune: Bar["tune"]): Bar => ({
  root,
  kind,
  tune,
});

/** Our own song. It has no words, because nobody may hear them. */
const song: readonly Bar[] = [
  bar(0, "MINOR", 0, undefined, 3),
  bar(0, "MINOR", 7, undefined, 3),
  bar(5, "MINOR", 8, 7, 5),
  bar(0, "MINOR", 3, undefined, undefined),
  bar(-5, "MAJOR", 2, undefined, 4),
  bar(-5, "MAJOR", 7, 5, 4),
  bar(0, "MINOR", 3, 2, 3),
  bar(0, "MINOR", 0, undefined, undefined),
  bar(3, "MAJOR", 7, undefined, 7),
  bar(3, "MAJOR", 10, undefined, 7),
  bar(-2, "MAJOR", 5, 7, 5),
  bar(-2, "MAJOR", 2, undefined, undefined),
  bar(5, "MINOR", 5, undefined, 8),
  bar(0, "MINOR", 7, 5, 3),
  bar(-5, "MAJOR", 2, 4, 5),
  bar(0, "MINOR", 0, undefined, undefined),
];
const pitchOf = (halftones: number) => 2 ** (halftones / 12);

/** In steps. It is planned that much earlier, or it would wait for a frame. */
const lead = 3;
/** From the middle of the picture to its edge. */
const halfWidth = 7;

/** Plays the bar that begins with this beat. */
function playBar(speaker: Speaker, beat: number, delay: number): void {
  const [start = 0, end = 0] = beats.slice(beat, beat + 2);
  const quarter = (end - start) / stepsPerSecond / 3;
  const { root, kind, tune } = song[beat % song.length] ?? (song[0] as Bar);
  speaker.play(drum, { delay });
  for (const count of [1, 2]) {
    speaker.play(chords[kind], {
      delay: delay + count * quarter,
      pitch: pitchOf(root),
    });
  }
  tune.forEach((halftones, count) => {
    if (halftones === undefined) return;
    speaker.play(reed, {
      delay: delay + count * quarter,
      pitch: pitchOf(halftones),
      volume: 1.5,
    });
  });
}

export function createSmugglerBoatSounds(canal: Canal): MinigameSounds {
  const { crews } = canal.details;
  /** The camera follows the own boat, and so do the ears. */
  const findListener = (pawns: readonly Pawn[], own: number): number => {
    const places = crews.map((_, team) => canal.leadOf(pawns, team)?.x ?? 0);
    if (own < 0) return Math.max(...places) + 2;
    return (places[findBench(canal.details, own).team] ?? 0) + 2;
  };

  return {
    designs: [
      drum,
      ...Object.values(chords),
      reed,
      oarPulls,
      crewPulls,
      oarSlips,
      gateOpens,
      smallSplash,
    ],
    // They sing on their own, and exactly to the beat.
    music: "SILENCE",
    // Whoever rows does not walk.
    hasSteps: false,
    findPan: ({ x }, { pawns }, own) =>
      panOf(x - findListener(pawns, own), halfWidth),

    play(speaker, { now, before, own }) {
      if (now.phase !== "PLAYING") return;
      for (const [beat, step] of beats.entries()) {
        const isDue = before.step < step - lead && step - lead <= now.step;
        if (!isDue) continue;
        playBar(speaker, beat, Math.max(0, step - now.step) / stepsPerSecond);
      }
      const listenerX = findListener(now.pawns, own);
      crews.forEach((crew, team) => {
        const boat = canal.leadOf(now.pawns, team);
        if (!boat) return;
        const isOurs = own < 0 || crew.includes(own);
        const pan = panOf(boat.x - listenerX, halfWidth);
        const [state, last] = [now, before].map(({ pawns }) =>
          canal.readBoat(pawns, team),
        );
        if (!state || !last) return;
        if (state.togetherAt > last.togetherAt) {
          speaker.play(crewPulls, { pan, volume: isOurs ? 1 : 0.35 });
        }
        state.strokes.forEach((stroke, bench) => {
          if (!stroke || stroke.step === last.strokes[bench]?.step) return;
          const isOwn = own < 0 || crew[bench] === own;
          const volume = isOwn ? 1 : isOurs ? 0.45 : 0.2;
          const isSlip = stroke.quality === "POOR";
          speaker.play(isSlip ? oarSlips : oarPulls, { pan, volume });
          if (isSlip) speaker.play(smallSplash, { pan, volume });
        });
      });
      const [opened = 0, wasOpened = 0] = [now, before].map(({ pawns }) =>
        canal.readGate(pawns),
      );
      if (opened > 0 && wasOpened === 0) {
        const bowX = smugglerBoat.gate.x - bowLength;
        speaker.play(gateOpens, { pan: panOf(bowX - listenerX, halfWidth) });
      }
    },
  };
}
