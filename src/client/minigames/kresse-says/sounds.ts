import {
  type Command,
  commands,
  findSpot,
  isMistake,
  type KresseSaysDetails,
  readAction,
} from "../../../shared/minigames/kresse-says.ts";
import type { SoundDesign } from "../../sound/design.ts";
import {
  megaphoneOn,
  syllables,
  type Vowel,
} from "../../sound/effects/host.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import { fallSteps, findShow } from "./show.ts";

/** "Zack!": a whip, a plank and her voice, all at once. */
const zack: SoundDesign = {
  name: "Kresse sagt zack",
  seconds: 0.34,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.wood, { pitch: 620, force: 1 });
    studio.strike(materials.sheet, { pitch: 900, force: 0.7, ringing: 0.2 });
    studio.noise({
      volume: [
        [0, 0.2],
        [0.05, 1.2],
        [0.09, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 1200],
          [0.08, 4200],
        ],
        1.3,
      ),
    });
    const horn = studio.dirt(5, studio.filter("bandpass", 1350, 0.9));
    studio.tone({
      at: 0.05,
      pitch: [
        [0, 300],
        [0.05, 350],
        [0.2, 270],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.05],
        [0.02, 1],
        [0.13, 0.7],
        [0.22, 0],
      ],
      into: horn,
    });
  },
};

/** The sign turns over with the command on it. */
const signFlips: SoundDesign = {
  name: "Kresse sagt sign",
  seconds: 0.2,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 380, force: 0.8 });
    studio.strike(materials.bone, { at: 0.03, pitch: 760, force: 0.7 });
  },
};

/** Something heavy is on its way down. */
const bucketFalls: SoundDesign = {
  name: "Kresse sagt bucket",
  seconds: 0.3,
  level: "ACTION",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 1500],
        [0.26, 520],
      ],
      volume: [
        [0, 0.1],
        [0.12, 0.8],
        [0.28, 0],
      ],
    });
  },
};

/** Tin on a head, and then everything that was in it. */
const compostLands: SoundDesign = {
  name: "Kresse sagt compost",
  seconds: 0.62,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 230, force: 1, ringing: 0.6 });
    studio.strike(materials.sheet, { pitch: 410, force: 0.8, ringing: 0.4 });
    studio.noise({
      at: 0.03,
      volume: [
        [0, 1.3],
        [0.08, 0.7],
        [0.4, 0],
      ],
      into: studio.flutter(
        24,
        0.7,
        studio.filter(
          "bandpass",
          [
            [0, 1500],
            [0.38, 380],
          ],
          0.8,
        ),
      ),
    });
    for (const [at, pitch] of [
      [0.3, 640],
      [0.42, 880],
      [0.5, 520],
    ] as const) {
      studio.tone({
        at,
        pitch: [
          [0, pitch],
          [0.05, pitch * 1.5],
        ],
        volume: [
          [0, 0.03],
          [0.01, 0.3],
          [0.06, 0],
        ],
      });
    }
  },
};

/** Boots to the side, or a belly to the ground. */
const hops: SoundDesign = {
  name: "Kresse sagt hop",
  seconds: 0.16,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.3],
        [0.03, 1],
        [0.12, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 500],
          [0.1, 1500],
        ],
        1,
      ),
    });
    studio.strike(materials.wood, { at: 0.02, pitch: 210, force: 0.5 });
  },
};

const vowels: Readonly<Record<Command, Vowel>> = {
  LEFT: "i",
  RIGHT: "e",
  JUMP: "o",
  DUCK: "u",
};
/** News that come later than this belong to another moment, in steps. */
const longestDelay = 10;

/** All of it follows from what the sign shows, never from what is known. */
export function createKresseSaysSounds(
  readDetails: () => KresseSaysDetails,
): MinigameSounds {
  return {
    designs: [
      zack,
      signFlips,
      bucketFalls,
      compostLands,
      hops,
      megaphoneOn,
      ...Object.values(syllables),
    ],

    play(speaker, { now, before, own }) {
      if (now.phase !== "PLAYING") return;
      const { figureCount } = readDetails();
      const placeOf = (position: number) => ({
        pan: panOf(findSpot(position, figureCount).x, figureCount * 0.8 + 1),
        volume: position === own || own < 0 ? 1 : 0.5,
      });
      now.pawns.forEach((pawn, position) => {
        const last = before.pawns[position];
        const isNew = readAction(pawn) && !(last && readAction(last));
        // Whoever jumps is heard anyway.
        if (isNew && readAction(pawn)?.command !== "JUMP") {
          speaker.play(hops, placeOf(position));
        }
      });

      const show = findShow(readDetails(), now.seenStep);
      const last = findShow(readDetails(), before.seenStep);
      if (!show) return;
      const isSame = last?.number === show.number;
      if (!isSame && show.age <= longestDelay) {
        if (show.hasZack) speaker.play(zack);
        else {
          speaker.play(megaphoneOn);
          speaker.play(syllables.e, { delay: 0.1, pitch: 0.85, volume: 0.7 });
        }
      }
      const { command } = show;
      const isShown = isSame && last.command !== undefined;
      if (command && !isShown && show.commandAge <= longestDelay) {
        speaker.play(signFlips);
        const pitch = 1.1 - 0.06 * commands.indexOf(command);
        const volume = show.hasZack ? 1 : 0.6;
        speaker.play(syllables[vowels[command]], { pitch, volume });
      }
      const { result, resultAge } = show;
      if (!result || resultAge > longestDelay + fallSteps) return;
      const ageBefore = isSame ? last.resultAge : -Infinity;
      result.verdicts.forEach((verdict, position) => {
        if (!isMistake(verdict)) return;
        if (ageBefore < 0) speaker.play(bucketFalls, placeOf(position));
        if (ageBefore < fallSteps && resultAge >= fallSteps) {
          speaker.play(compostLands, placeOf(position));
        }
      });
    },
  };
}
