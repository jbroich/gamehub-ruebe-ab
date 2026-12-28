import {
  type Board,
  homeX,
  isSliced,
  readState,
} from "../../../shared/minigames/cleaver.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** It goes up a bit before it comes down. That is all the time there is. */
const bladeRises: SoundDesign = {
  name: "Hackbeil announcement",
  seconds: 0.6,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.wood, { pitch: 310, force: 0.6 });
    // Steel that is looking forward to it
    for (const [ratio, volume] of [
      [1, 1],
      [1.51, 0.6],
      [2.76, 0.4],
    ] as const) {
      studio.tone({
        pitch: [
          [0, 480 * ratio],
          [0.53, 1010 * ratio],
        ],
        shape: "triangle",
        volume: [
          [0, 0.15 * volume],
          [0.45, volume],
          [0.57, 0],
        ],
        into: studio.flutter(36, 0.35),
      });
    }
  },
};

/** Through the air, through whoever was slow, and into the wood. */
const cleaverHits: SoundDesign = {
  name: "Hackbeil blow",
  seconds: 0.75,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.tone({
      pitch: [
        [0, 290],
        [0.05, 125],
        [0.45, 95],
      ],
      volume: [
        [0, 1],
        [0.1, 0.7],
        [0.5, 0],
      ],
      into: studio.dirt(7, studio.filter("lowpass", 2100)),
    });
    studio.strike(materials.wood, { pitch: 165, force: 1 });
    studio.strike(materials.sheet, { pitch: 520, force: 0.6, ringing: 0.6 });
  },
};

/** One slice after the other, all of them equally thick. */
const fallsIntoSlices: SoundDesign = {
  name: "Hackbeil slices",
  seconds: 0.75,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    for (let slice = 0; slice < 7; slice++) {
      const at = 0.02 + slice * 0.062;
      studio.noise({
        at,
        volume: [
          [0, 0.8],
          [0.035, 0],
        ],
        into: studio.filter("bandpass", 2200 - slice * 130, 1),
      });
      studio.strike(materials.wood, {
        at,
        pitch: 420 - slice * 24,
        force: 0.7,
        ringing: 0.5,
      });
    }
    for (const at of [0.42, 0.5, 0.6]) {
      studio.strike(materials.body, { at, pitch: 200, force: 0.5 });
    }
  },
};

/** In the same notch once more, and it does not come out. */
const bladeSticks: SoundDesign = {
  name: "Hackbeil stuck",
  seconds: 1,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.wood, { pitch: 230, force: 0.7 });
    studio.tone({
      pitch: [
        [0, 290],
        [0.1, 215],
        [0.9, 205],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.5],
        [0.04, 1],
        [0.92, 0],
      ],
      into: studio.flutter(
        [
          [0, 11],
          [0.9, 24],
        ],
        0.95,
        studio.filter("bandpass", 900, 0.8),
      ),
    });
  },
};

/** To the left, to the right, and please hurry. */
const bladeRattles: SoundDesign = {
  name: "Hackbeil rattling",
  seconds: 0.22,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 380, force: 0.8, ringing: 0.2 });
    studio.noise({
      volume: [
        [0, 0.7],
        [0.14, 0],
      ],
      into: studio.flutter(39, 0.8, studio.filter("bandpass", 1000, 1.1)),
    });
  },
};

/** Out, and everybody on the board had better know that. */
const bladeIsFree: SoundDesign = {
  name: "Hackbeil free again",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 350, force: 0.9 });
    studio.strike(materials.sheet, { pitch: 640, force: 0.9, ringing: 0.6 });
  },
};

/** A little paper flag on a toothpick. */
const takesFlag: SoundDesign = {
  name: "Hackbeil flag",
  seconds: 0.35,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.bone, { pitch: 980, force: 0.8 });
    studio.noise({
      at: 0.02,
      volume: [
        [0, 0.6],
        [0.05, 0.9],
        [0.3, 0],
      ],
      into: studio.flutter(26, 0.9, studio.filter("bandpass", 2600, 0.9)),
    });
  },
};

/** Into the cheese at home, next to all the other ones. */
const flagIsHome: SoundDesign = {
  name: "Hackbeil flag at home",
  seconds: 0.75,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.wood, { pitch: 390, force: 0.8 });
    for (const [at, pitch] of [
      [0.04, 698],
      [0.14, 1046],
    ] as const) {
      studio.strike(materials.bell, { at, pitch, force: 0.7, ringing: 0.27 });
    }
  },
};

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 8;

/** In which direction whoever is stuck pulled last, or 0. */
const readPull = ({ ride }: Pawn): number => ride?.marks[2] ?? 0;

/**
 * Everybody is shown at the same moment here, and everything is in the pawns.
 * Whether a blow hits an old notch is known before, but nobody hears it until
 * the blade is in there.
 */
export function createCleaverSounds(board: Board): MinigameSounds {
  return {
    designs: [
      bladeRises,
      cleaverHits,
      fallsIntoSlices,
      bladeSticks,
      bladeRattles,
      bladeIsFree,
      takesFlag,
      flagIsHome,
    ],
    // Whoever sits on a cleaver does not walk.
    hasSteps: (position) => !board.isLeader(position),

    play(speaker, { now, before, own }) {
      const { phase, pawns } = now;
      if (phase !== "PLAYING") return;
      for (const [position, pawn] of pawns.entries()) {
        const last = before.pawns[position];
        if (!last) continue;
        const pan = panOf(pawn.x, halfWidth);
        if (board.isLeader(position)) {
          const [state, was] = [readState(pawn), readState(last)];
          const isStuck = state === "STUCK";
          if (state === "ANNOUNCED" && was !== "ANNOUNCED") {
            speaker.play(bladeRises, { pan });
          }
          // It hits in its last step of falling, so the state would be late.
          if (pawn.y === 0 && last.y > 0) speaker.play(cleaverHits, { pan });
          if (isStuck && was !== "STUCK") speaker.play(bladeSticks, { pan });
          if (!isStuck && was === "STUCK") speaker.play(bladeIsFree, { pan });
          const pull = readPull(pawn);
          if (isStuck && pull !== 0 && pull !== readPull(last)) {
            // To each side, it complains a bit differently.
            speaker.play(bladeRattles, { pan, pitch: pull < 0 ? 0.88 : 1.06 });
          }
          continue;
        }
        const place = {
          pan,
          volume: position === own || own < 0 ? 1 : 0.6,
        };
        if (isSliced(pawn) && !isSliced(last)) {
          speaker.play(fallsIntoSlices, { pan, delay: 0.05 });
        }
        if (pawn.loot && !last.loot) speaker.play(takesFlag, place);
        if (last.loot && !pawn.loot && pawn.x <= homeX && !isSliced(pawn)) {
          speaker.play(flagIsHome, place);
        }
      }
    },
  };
}
