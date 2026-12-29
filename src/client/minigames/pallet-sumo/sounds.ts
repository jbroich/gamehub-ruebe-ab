import {
  isWon,
  type Pallet,
  palletSumo,
  type PalletSide,
} from "../../../shared/minigames/pallet-sumo.ts";
import { hasFallen, stepsPerSecond } from "../../../shared/movement.ts";
import { waterY } from "../../scene/pallet-sumo/measures.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { smallSplash, splash } from "../../sound/effects/water.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** The harbor basin at night. It has seen worse. */
const waterLaps: SoundDesign = {
  name: "Palettensumo water",
  seconds: 6,
  level: "BACKGROUND",
  isLoop: true,
  build(studio) {
    // Every wave is a bit different, but all of them fit into the round.
    for (const [at, seconds, volume] of [
      [0, 1.7, 0.8],
      [1.4, 1.5, 0.5],
      [2.6, 2, 1],
      [4.3, 1.6, 0.6],
      [6, 1.7, 0.8],
    ] as const) {
      studio.noise({
        at,
        volume: [
          [0, 0.02],
          [seconds * 0.45, volume],
          [seconds, 0],
        ],
        into: studio.filter("bandpass", 620 + 160 * volume, 0.8),
      });
    }
    studio.noise({
      volume: [
        [0, 0.12],
        [studio.seconds, 0.12],
      ],
      into: studio.filter("lowpass", 420),
    });
  },
};

/** A plank that still holds, but complains about it. */
const plankCreaks: SoundDesign = {
  name: "Palettensumo plank creaks",
  seconds: palletSumo.announcedSteps / stepsPerSecond,
  level: "ACTION",
  build(studio) {
    const { seconds } = studio;
    studio.tone({
      pitch: [
        [0, 190],
        [seconds * 0.5, 240],
        [seconds, 330],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.05],
        [seconds * 0.3, 0.4],
        [seconds * 0.95, 1],
        [seconds, 0],
      ],
      into: studio.flutter(
        [
          [0, 9],
          [seconds, 42],
        ],
        1,
        studio.filter("bandpass", 1050, 1.3),
        "square",
      ),
    });
  },
};

/** And here it goes, with all of its nails. */
const plankBreaks: SoundDesign = {
  name: "Palettensumo plank breaks",
  seconds: 0.45,
  level: "EVENT",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.05, 0],
      ],
      into: studio.filter("bandpass", 2200, 0.6),
    });
    for (const [at, pitch, force] of [
      [0, 290, 1],
      [0.03, 420, 0.8],
      [0.075, 240, 0.7],
      [0.13, 510, 0.4],
    ] as const) {
      studio.strike(materials.wood, { at, pitch, force });
    }
    studio.strike(materials.iron, { at: 0.05, pitch: 1400, force: 0.3 });
  },
};

/** One plank after the other, and somebody has a hammer. */
const planksReturn: SoundDesign = {
  name: "Palettensumo planks return",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    for (const [index, pitch] of [260, 300, 340, 390].entries()) {
      const at = index * 0.085;
      studio.strike(materials.wood, { at, pitch, force: 0.7 });
      studio.strike(materials.iron, { at, pitch: pitch * 4, force: 0.2 });
    }
  },
};

/** The crane lets go of somebody it has fished out. */
const craneDrops: SoundDesign = {
  name: "Palettensumo crane",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    for (let link = 0; link < 7; link++) {
      studio.strike(materials.iron, {
        at: link * 0.034,
        pitch: 520 + (link % 3) * 90,
        force: 0.6 - link * 0.05,
        ringing: 0.25,
      });
    }
    studio.strike(materials.iron, { at: 0.02, pitch: 300, force: 0.8 });
  },
};

/** From giving way to hitting the water, as the scene shows it. */
const plankFallSteps = 0.69 * stepsPerSecond;
/** Whoever is this deep has gone under. */
const underWaterY = waterY - 0.6;

const pans: Readonly<Record<PalletSide, number>> = {
  LEFT: -0.6,
  RIGHT: 0.6,
  BACK: 0,
  FRONT: 0,
};

export function createPalletSumoSounds(pallet: Pallet): MinigameSounds {
  /** The latest break that this page already knew, by its step. */
  let latestBreak: number | undefined;
  return {
    designs: [
      waterLaps,
      plankCreaks,
      plankBreaks,
      planksReturn,
      craneDrops,
      splash,
      smallSplash,
    ],

    play(speaker, { now, before }) {
      speaker.keep(waterLaps);
      const { breaks, falls } = pallet.details;
      latestBreak ??= breaks.at(-1)?.step ?? 0;
      for (const { side, step } of breaks) {
        if (step <= latestBreak) continue;
        latestBreak = step;
        // The news came a bit late, but it breaks when it breaks.
        const left = Math.max(1, step - now.step);
        const pitch = Math.max(1, palletSumo.announcedSteps / left);
        if (pitch < 2) speaker.play(plankCreaks, { pan: pans[side], pitch });
      }
      for (const [index, { step }] of falls.entries()) {
        const isLast = isWon(falls.slice(0, index + 1));
        const at = step + palletSumo.repairSteps;
        if (!isLast && hasPassed(at, before.step, now.step)) {
          speaker.play(planksReturn);
        }
      }
      for (const { side, step } of breaks) {
        const pan = pans[side];
        const happens = (at: number) => hasPassed(at, before.step, now.step);
        if (happens(step)) speaker.play(plankBreaks, { pan });
        if (happens(step + plankFallSteps)) speaker.play(smallSplash, { pan });
      }
      for (const [position, pawn] of now.pawns.entries()) {
        const last = before.pawns[position];
        if (!last) continue;
        const pan = panOf(pawn.x, 6);
        if (last.y >= underWaterY && pawn.y < underWaterY) {
          speaker.play(splash, { pan });
        }
        if (hasFallen(last) && !hasFallen(pawn)) {
          speaker.play(craneDrops, { pan });
        }
      }
    },
  };
}
