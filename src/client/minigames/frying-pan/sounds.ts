import { waves } from "../../../shared/minigames/frying-pan.ts";
import { hasFallen, stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import { findHeat } from "./flat-picture.ts";

/** Fat that gets hotter. No two bubbles in it are alike. */
const fatSizzles: SoundDesign = {
  name: "Bratfett sizzling",
  seconds: 2,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.6],
        [studio.seconds, 0.6],
      ],
      into: studio.flutter(23, 0.4, studio.filter("bandpass", 4200, 0.6)),
    });
    for (let bubble = 0; bubble < studio.seconds * 26; bubble++) {
      studio.noise({
        at: bubble / 26,
        volume: [
          [0, 0.35 + ((bubble * 7) % 10) * 0.09],
          [0.022, 0],
        ],
        into: studio.filter("bandpass", 1500 + ((bubble * 11) % 13) * 260, 2),
      });
    }
  },
};

/** Somebody turns up the gas. */
const gasIgnites: SoundDesign = {
  name: "Bratfett gas",
  seconds: 0.7,
  level: "EVENT",
  build(studio) {
    for (const at of [0, 0.07]) {
      studio.strike(materials.bone, { at, pitch: 1300, force: 0.6 });
    }
    studio.noise({
      at: 0.12,
      volume: [
        [0, 0.2],
        [0.05, 1.4],
        [0.5, 0],
      ],
      into: studio.flutter(27, 0.4, studio.filter("bandpass", 620, 0.7)),
    });
    studio.tone({
      at: 0.12,
      pitch: [
        [0, 130],
        [0.08, 235],
        [0.4, 150],
      ],
      volume: [
        [0, 0.2],
        [0.05, 0.8],
        [0.45, 0],
      ],
      into: studio.dirt(4, studio.filter("lowpass", 1500)),
    });
  },
};

/** Red from one side to the other. Whoever is not in a cool place now is late. */
const panGlows: SoundDesign = {
  name: "Bratfett glow",
  seconds: 1.05,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.sheet, { pitch: 230, force: 1, ringing: 0.9 });
    studio.noise({
      volume: [
        [0, 0.8],
        [0.06, 1.3],
        [0.95, 0],
      ],
      into: studio.flutter(
        31,
        0.5,
        studio.filter(
          "bandpass",
          [
            [0, 1700],
            [0.1, 4200],
            [0.95, 2600],
          ],
          0.6,
        ),
      ),
    });
  },
};

/** Like a kettle that has been waiting for this. No words, only steam. */
const screams: SoundDesign = {
  name: "Bratfett scream",
  seconds: 0.75,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    for (const [ratio, volume] of [
      [1, 1],
      [1.26, 0.6],
    ] as const) {
      studio.tone({
        pitch: [
          [0, 700 * ratio],
          [0.09, 1650 * ratio],
          [0.4, 1500 * ratio],
          [0.7, 800 * ratio],
        ],
        shape: "triangle",
        volume: [
          [0, 0.3 * volume],
          [0.05, volume],
          [0.4, 0.8 * volume],
          [0.72, 0],
        ],
        vibrato: { perSecond: 17, depth: 0.05 },
      });
    }
    studio.noise({
      volume: [
        [0, 0.9],
        [0.3, 0],
      ],
      into: studio.filter("bandpass", 3900, 0.7),
    });
  },
};

/** Somebody has hit the bell on the pass: table four, once well done. */
const dishIsReady: SoundDesign = {
  name: "Bratfett dish is ready",
  seconds: 1.3,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.bell, { pitch: 1760, force: 1, ringing: 0.7 });
    studio.strike(materials.bell, { at: 0.17, pitch: 1760, force: 0.8 });
    // And a plate, because it did not land softly.
    studio.strike(materials.glass, { at: 0.02, pitch: 480, force: 0.6 });
    studio.strike(materials.sheet, { at: 0.03, pitch: 260, force: 0.5 });
  },
};

/** So long after the last blister, somebody lands on the plate. */
const servedAfter = 1.05 * stepsPerSecond;

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 8;
/** No two of them scream alike. */
const pitches = [1, 0.8, 1.18, 0.9, 1.3, 0.72] as const;

export function createFryingPanSounds(): MinigameSounds {
  return {
    designs: [fatSizzles, gasIgnites, panGlows, screams, dishIsReady],

    play(speaker, { now, before, own }) {
      const { phase, step, pawns } = now;
      if (phase !== "PLAYING") return;
      const heat = findHeat(step);
      if (heat > 0) {
        speaker.keep(fatSizzles, {
          // Most of it only comes shortly before it glows.
          volume: heat ** 1.6,
          pitch: 0.75 + 0.45 * heat,
        });
      }
      for (const { from, glowsAt } of waves) {
        if (hasPassed(from, before.step, step)) speaker.play(gasIgnites);
        if (hasPassed(glowsAt, before.step, step)) speaker.play(panGlows);
      }
      for (const [position, pawn] of pawns.entries()) {
        const { burntAt, x } = pawn;
        if (burntAt === undefined) continue;
        const servedAt = burntAt + servedAfter;
        if (hasFallen(pawn) && hasPassed(servedAt, before.step, step)) {
          speaker.play(dishIsReady, { pan: panOf(x, halfWidth) });
        }
        if (burntAt === before.pawns[position]?.burntAt) continue;
        // Whoever opens the page later does not hear all of them once more.
        if (step - burntAt >= stepsPerSecond) continue;
        speaker.play(screams, {
          pan: panOf(x, halfWidth),
          volume: position === own || own < 0 ? 1 : 0.6,
          pitch: pitches[position] ?? 1,
        });
      }
    },
  };
}
