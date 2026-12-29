import {
  alleyPainters as rules,
  findEmptySteps,
  findPainter,
} from "../../../shared/minigames/alley-painters.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { smallSplash } from "../../sound/effects/water.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import { findNewSmear } from "./paint-watch.ts";

/** Ten liters of paint, a tin bucket, and somebody in between. */
const drenched: SoundDesign = {
  name: "Gassenmaler drenched",
  seconds: 1.1,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.sheet, { pitch: 310, force: 1, ringing: 0.6 });
    studio.noise({
      volume: [
        [0, 1.6],
        [0.08, 2],
        [0.5, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 480],
          [0.1, 1700],
          [0.5, 600],
        ],
        0.7,
      ),
    });
    studio.tone({
      pitch: [
        [0, 250],
        [0.16, 82],
      ],
      volume: [
        [0, 0.9],
        [0.24, 0],
      ],
      into: studio.dirt(3, studio.filter("lowpass", 1000, 0.7)),
    });
    // Thick drops, so each of them goes down in the end.
    for (let drop = 0; drop < 9; drop++) {
      const pitch = studio.between(380, 760);
      studio.tone({
        at: 0.32 + drop * 0.075,
        pitch: [
          [0, pitch * 1.4],
          [0.07, pitch * 0.7],
        ],
        volume: [
          [0, 0.02],
          [0.01, 0.34 - drop * 0.025],
          [0.08, 0],
        ],
      });
    }
  },
};

/** What leaks out while somebody runs. */
const leaks: SoundDesign = {
  name: "Gassenmaler leak",
  seconds: 1.6,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.5],
        [studio.seconds, 0.5],
      ],
      into: studio.flutter(10, 0.6, studio.filter("bandpass", 1150, 1.4)),
    });
    for (let drop = 0; drop < 11; drop++) {
      const pitch = studio.between(520, 980);
      studio.tone({
        at: 0.05 + drop * 0.135,
        pitch: [
          [0, pitch],
          [0.05, pitch * 1.6],
        ],
        volume: [
          [0, 0.02],
          [0.008, 0.6],
          [0.055, 0],
        ],
      });
    }
  },
};

/** Full again. Higher and higher, like every bucket below a tap. */
const refilled: SoundDesign = {
  name: "Gassenmaler refilled",
  seconds: 0.4,
  level: "ACTION",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 340],
        [0.26, 860],
      ],
      volume: [
        [0, 0.1],
        [0.2, 0.7],
        [0.32, 0],
      ],
    });
    studio.strike(materials.sheet, {
      at: 0.24,
      pitch: 720,
      force: 0.6,
      ringing: 0.4,
    });
  },
};

/** In the last seconds, the first drops of the rain fall. */
const thunder: SoundDesign = {
  name: "Gassenmaler thunder",
  seconds: 2.2,
  level: "EVENT",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.05],
        [0.25, 1],
        [0.7, 0.45],
        [1, 0.8],
        [2.1, 0],
      ],
      into: studio.flutter(
        6,
        0.5,
        studio.dirt(3, studio.filter("lowpass", 420, 0.8)),
      ),
    });
  },
};

/** The rain is announced so long before it washes everything away. */
const thunderAt = rules.lastStep - 5 * stepsPerSecond;
const halfWidth = 8;

export function createAlleyPaintersSounds(): MinigameSounds {
  return {
    designs: [drenched, leaks, refilled, thunder, smallSplash],

    play(speaker, { now, before, own }) {
      if (now.phase !== "PLAYING") return;
      if (hasPassed(thunderAt, before.step, now.step)) speaker.play(thunder);
      now.pawns.forEach((pawn, position) => {
        const last = before.pawns[position];
        const pan = panOf(pawn.x, halfWidth);
        const isOwn = position === own || own < 0;
        if (findNewSmear(last, pawn) !== undefined) {
          speaker.play(drenched, { pan, volume: isOwn ? 1 : 0.8 });
        }
        const [was, empty] = [findEmptySteps(last), findEmptySteps(pawn)];
        if (empty > was) {
          speaker.play(smallSplash, { pan, volume: isOwn ? 1 : 0.5 });
        }
        if (position !== own) return;
        if (was > 0 && empty === 0) speaker.play(refilled, { pan });
        const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
        if (speed < 1 || findPainter(pawn, position) === undefined) return;
        speaker.keep(leaks, { pan, volume: Math.min(1, speed / 4) });
      });
    },
  };
}
