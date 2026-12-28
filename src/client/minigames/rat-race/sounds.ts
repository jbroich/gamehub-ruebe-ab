import { readRat } from "../../../shared/minigames/rat-race.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { smallSplash } from "../../sound/effects/water.ts";
import { materials } from "../../sound/materials.ts";
import {
  type MinigameSounds,
  trackMusic,
} from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** Many small feet with claws, and a belly that drags along. */
const ratRuns: SoundDesign = {
  name: "Rattenrennen gallop",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    // Three beats and a pause, that is how something this fat gallops.
    for (let leap = 0; leap < studio.seconds * 4; leap++) {
      for (const [at, pitch, force] of [
        [0, 820, 0.8],
        [0.045, 940, 0.6],
        [0.1, 700, 0.9],
      ] as const) {
        studio.strike(materials.bone, { at: leap / 4 + at, pitch, force });
        studio.strike(materials.body, {
          at: leap / 4 + at,
          pitch: pitch / 5,
          force: force * 0.8,
          ringing: 0.4,
        });
      }
      studio.noise({
        at: leap / 4 + 0.1,
        volume: [
          [0, 0.3],
          [0.08, 0],
        ],
        into: studio.filter("bandpass", 1600, 0.9),
      });
    }
  },
};

/** It found cheese, and good manners were never its thing. */
const ratEats: SoundDesign = {
  name: "Rattenrennen feast",
  seconds: 0.8,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    for (let bite = 0; bite < studio.seconds / 0.2; bite++) {
      studio.noise({
        at: bite * 0.2,
        volume: [
          [0, 0.05],
          [0.02, 1],
          [0.09, 0],
        ],
        into: studio.filter("bandpass", bite % 2 === 0 ? 1300 : 950, 2.2),
      });
      studio.tone({
        at: bite * 0.2 + 0.05,
        pitch: [
          [0, 240],
          [0.05, 420],
        ],
        volume: [
          [0, 0.02],
          [0.015, 0.4],
          [0.06, 0],
        ],
      });
    }
  },
};

/** Somebody bit it, and now it is everybody's problem. */
const ratGoesMad: SoundDesign = {
  name: "Rattenrennen squeal",
  seconds: 0.85,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 900],
        [0.07, 2300],
        [0.32, 1750],
        [0.42, 2500],
        [0.78, 1200],
      ],
      shape: "triangle",
      volume: [
        [0, 0.1],
        [0.03, 1],
        [0.5, 0.7],
        [0.8, 0],
      ],
      vibrato: { perSecond: 27, depth: 0.07 },
      into: studio.dirt(2.5),
    });
  },
};

const ratBites: SoundDesign = {
  name: "Rattenrennen bite",
  seconds: 0.18,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.bone, { pitch: 1250, force: 1, ringing: 1.5 });
    studio.strike(materials.bone, { at: 0.03, pitch: 890, force: 0.9 });
    studio.strike(materials.wood, { at: 0.03, pitch: 340, force: 0.6 });
  },
};

/** Straight into the rubbish. Cans take the longest to calm down. */
const intoRubbish: SoundDesign = {
  name: "Rattenrennen rubbish",
  seconds: 0.9,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 285, force: 1, ringing: 0.6 });
    studio.strike(materials.barrel, { pitch: 118, force: 0.8, ringing: 0.6 });
    let at = 0.07;
    for (let distance = 0.13; distance > 0.02; distance *= 0.8) {
      studio.strike(materials.sheet, {
        at,
        pitch: 760 + 900 * distance,
        force: 0.15 + 2.6 * distance,
        ringing: 0.2,
      });
      at += distance;
    }
  },
};

/** Down the drain, which is where everybody wanted to go. */
const downTheDrain: SoundDesign = {
  name: "Rattenrennen drain",
  seconds: 0.85,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.iron, { pitch: 350, force: 0.9, ringing: 0.8 });
    studio.tone({
      at: 0.05,
      pitch: [
        [0, 560],
        [0.5, 120],
      ],
      shape: "triangle",
      volume: [
        [0, 0.05],
        [0.06, 0.9],
        [0.5, 0],
      ],
      into: studio.flutter(
        [
          [0, 14],
          [0.5, 26],
        ],
        0.7,
      ),
    });
  },
};

/** In meters. Rats further away than this are somebody else's business. */
const earshot = 14;
/** From the own rat to the edge of the picture. */
const halfWidth = 8;
/** In meters per second */
const usualSpeed = 6.5;

/** The camera runs along with the own rat, and so do the ears. */
function findListener(pawns: readonly Pawn[], own: number): number {
  return pawns[own]?.x ?? Math.max(...pawns.map(({ x }) => x)) - 2;
}

export function createRatRaceSounds(): MinigameSounds {
  return {
    designs: [
      ratRuns,
      ratEats,
      ratGoesMad,
      ratBites,
      intoRubbish,
      downTheDrain,
      smallSplash,
    ],
    music: trackMusic,
    // The rats do all the work.
    hasSteps: false,
    findPan: ({ x }, { pawns }, own) =>
      panOf(x - findListener(pawns, own), halfWidth),

    play(speaker, { now, before, own }) {
      const listenerX = findListener(now.pawns, own);
      for (const [position, pawn] of now.pawns.entries()) {
        const last = before.pawns[position];
        const distance = Math.abs(pawn.x - listenerX);
        if (!last || distance > earshot) continue;
        const closeness = 1 - distance / earshot;
        const volume = position === own ? 1 : 0.6 * closeness;
        const place = { volume, pan: panOf(pawn.x - listenerX, halfWidth) };
        const voice = { ...place, voice: position };
        const [rat, wasRat] = [readRat(pawn), readRat(last)];
        const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
        const isOnGround = pawn.velocityY === 0;

        if (rat.appetite > 0) speaker.keep(ratEats, voice);
        else if (isOnGround && speed > 1 && pawn.staggerSteps === 0) {
          speaker.keep(ratRuns, { ...voice, pitch: speed / usualSpeed });
        }
        if (rat.madness > wasRat.madness) speaker.play(ratGoesMad, place);
        if (pawn.shoveCoolDownSteps > last.shoveCoolDownSteps) {
          speaker.play(ratBites, place);
        }
        if (pawn.staggerSteps > last.staggerSteps) {
          speaker.play(intoRubbish, place);
        }
        if (rat.place > 0 && wasRat.place === 0) {
          speaker.play(downTheDrain, place);
          speaker.play(smallSplash, { ...place, delay: 0.42 });
        }
      }
    },
  };
}
