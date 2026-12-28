import {
  type BottleHuntDetails,
  bottleHunt as rules,
  findLoad,
  findMachines,
  findWorth,
} from "../../../shared/minigames/bottle-hunt.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** One more on the tower. */
const picksBottle: SoundDesign = {
  name: "Pfandjagd bottle",
  seconds: 0.3,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.glass, { pitch: 690, force: 0.9, ringing: 0.6 });
    studio.strike(materials.glass, { at: 0.035, pitch: 1010, force: 0.5 });
  },
};

/** All of that work, and half of it is broken. */
const towerFalls: SoundDesign = {
  name: "Pfandjagd tower falls",
  seconds: 1.1,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    for (let bottle = 0; bottle < 9; bottle++) {
      const at = bottle ** 1.25 * 0.045;
      studio.strike(materials.glass, {
        at,
        pitch: studio.between(620, 1500),
        force: 0.9 - bottle * 0.06,
        ringing: 0.45,
      });
      if (bottle % 2 > 0) continue;
      studio.noise({
        at,
        volume: [
          [0, 0.8 - bottle * 0.06],
          [0.08, 0],
        ],
        into: studio.filter("bandpass", 4300, 0.7),
      });
    }
  },
};

/** Down the throat of a machine that has never said thank you. */
const machineTakes: SoundDesign = {
  name: "Pfandjagd machine takes a bottle",
  seconds: 0.3,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.glass, { pitch: 520, force: 0.7, ringing: 0.3 });
    studio.noise({
      at: 0.03,
      volume: [
        [0, 0.9],
        [0.14, 0],
      ],
      into: studio.flutter(52, 0.8, studio.filter("bandpass", 1100, 1)),
    });
    studio.strike(materials.sheet, { at: 0.13, pitch: 250, force: 0.6 });
  },
};

const coinFalls: SoundDesign = {
  name: "Pfandjagd coin",
  seconds: 0.4,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.coin, { pitch: 2350, force: 0.9, ringing: 0.8 });
    studio.strike(materials.sheet, { at: 0.03, pitch: 480, force: 0.4 });
    studio.strike(materials.coin, { at: 0.09, pitch: 2700, force: 0.5 });
  },
};

/** It has swallowed something the wrong way. */
const machineJams: SoundDesign = {
  name: "Pfandjagd jam",
  seconds: 0.95,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 210, force: 0.9, ringing: 0.5 });
    const box = studio.dirt(4, studio.filter("bandpass", 700, 0.9));
    for (const at of [0.1, 0.38, 0.62]) {
      studio.tone({
        at,
        pitch: [
          [0, 175],
          [0.18, 131],
        ],
        shape: "square",
        volume: [
          [0, 0.2],
          [0.02, 0.9],
          [0.16, 0.7],
          [0.21, 0],
        ],
        into: studio.flutter(33, 0.7, box),
      });
    }
  },
};

/** The only language it understands. */
const machineIsKicked: SoundDesign = {
  name: "Pfandjagd kick",
  seconds: 0.45,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 230, force: 1, ringing: 0.6 });
    studio.strike(materials.barrel, { pitch: 140, force: 0.8, ringing: 0.5 });
    studio.strike(materials.glass, { at: 0.06, pitch: 900, force: 0.4 });
  },
};

/** And now it works again, as if nothing had happened. */
const machineRecovers: SoundDesign = {
  name: "Pfandjagd machine works again",
  seconds: 0.6,
  level: "EVENT",
  build(studio) {
    const box = studio.filter("bandpass", 1100, 0.8);
    for (const [at, pitch] of [
      [0, 440],
      [0.1, 554],
      [0.2, 880],
    ] as const) {
      studio.tone({
        at,
        pitch,
        shape: "square",
        volume: [
          [0, 0.3],
          [0.01, 0.8],
          [0.09, 0],
        ],
        into: box,
      });
    }
    studio.strike(materials.coin, { at: 0.3, pitch: 2500, force: 0.6 });
  },
};

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 8;

/** Bottles are in the pawns, and machines in the news. Both are shown at once. */
export function createBottleHuntSounds(
  readDetails: () => BottleHuntDetails,
): MinigameSounds {
  let known = readDetails().machines;
  const places = findMachines(readDetails().figureCount);

  return {
    designs: [
      picksBottle,
      towerFalls,
      machineTakes,
      coinFalls,
      machineJams,
      machineIsKicked,
      machineRecovers,
    ],

    play(speaker, { now, before, own }) {
      const { phase, step, pawns } = now;
      const { machines } = readDetails();
      const last = known;
      known = machines;
      if (phase !== "PLAYING") return;
      for (const [position, pawn] of pawns.entries()) {
        const load = findLoad(pawn);
        const had = findLoad(before.pawns[position] ?? pawn);
        const pan = panOf(pawn.x, halfWidth);
        const isOwn = position === own || own < 0;
        if (load > had) {
          speaker.play(picksBottle, {
            pan,
            volume: isOwn ? 1 : 0.45,
            // The higher the tower, the higher it clinks.
            pitch: 0.85 + 0.06 * load,
          });
        }
        // Whoever feeds a machine loses one after the other, and none breaks.
        if (load < had && pawn.staggerSteps > 0) {
          const share = Math.min(1, (had - load) / 5);
          const volume = (0.5 + 0.5 * share) * (isOwn ? 1 : 0.7);
          speaker.play(towerFalls, { pan, volume });
        }
      }

      for (const [index, machine] of machines.entries()) {
        const was = last[index];
        if (!was) continue;
        const { customer, streak, kicksLeft, kickedAt } = machine;
        const pan = panOf(places[index]?.x ?? 0, halfWidth);
        const volume = customer === own || own < 0 ? 1 : 0.5;
        if (streak > was.streak) {
          speaker.play(machineTakes, { pan, volume });
          // Every further coin of a tower is worth more.
          const pitch = 0.9 + 0.07 * Math.min(8, findWorth(was.streak, step));
          speaker.play(coinFalls, { pan, volume, pitch, delay: 0.14 });
        }
        if (kicksLeft > 0 && was.kicksLeft === 0) {
          speaker.play(machineJams, { pan, delay: 0.1 });
        }
        if (kickedAt === undefined || kickedAt === was.kickedAt) continue;
        const pitch = 1.24 - (0.24 * kicksLeft) / rules.kicksNeeded;
        speaker.play(machineIsKicked, { pan, pitch });
        if (kicksLeft === 0) {
          speaker.play(machineRecovers, { pan, delay: 0.15 });
        }
      }
    },
  };
}
