import {
  readDial,
  safeCracker,
} from "../../../shared/minigames/safe-cracker.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import type { Locks } from "./locks.ts";

/** One mark of the dial goes by. There may be more than 40 of them a second. */
const dialTicks: SoundDesign = {
  name: "Tresorknacker tick",
  seconds: 0.05,
  level: "DETAIL",
  build(studio) {
    studio.strike(materials.bone, { pitch: 1500, force: 0.7, ringing: 0.5 });
    studio.strike(materials.iron, { pitch: 2600, force: 0.3, ringing: 0.06 });
  },
};

/** The same mark close to the catch: something in there gives way. */
const dialClicks: SoundDesign = {
  name: "Tresorknacker tick at the catch",
  seconds: 0.09,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 430, force: 1, ringing: 0.5 });
    studio.strike(materials.iron, { pitch: 900, force: 0.6, ringing: 0.14 });
    studio.strike(materials.bone, { at: 0.012, pitch: 700, force: 0.6 });
  },
};

/** The needle trembles, also while the dial stands still. */
const needleTrembles: SoundDesign = {
  name: "Tresorknacker needle",
  seconds: 0.5,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    for (let beat = 0; beat < studio.seconds * 16; beat++) {
      studio.strike(materials.iron, {
        at: beat / 16,
        pitch: 1750 + (beat % 2) * 260,
        force: 0.5,
        ringing: 0.12,
      });
    }
  },
};

/** The dial stands right there. Now nobody may touch it. */
const boltCatches: SoundDesign = {
  name: "Tresorknacker catch",
  seconds: 0.16,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 290, force: 1, ringing: 0.7 });
    studio.strike(materials.iron, { pitch: 620, force: 0.7, ringing: 0.25 });
  },
};

const boltSprings: SoundDesign = {
  name: "Tresorknacker bolt",
  seconds: 0.7,
  level: "SIGNAL",
  build(studio) {
    studio.strike(materials.iron, { pitch: 240, force: 1, ringing: 0.9 });
    studio.strike(materials.sheet, { pitch: 330, force: 0.6, ringing: 0.4 });
    studio.strike(materials.wood, { at: 0.05, pitch: 180, force: 1 });
    studio.strike(materials.iron, { at: 0.08, pitch: 480, force: 0.7 });
  },
};

/** As thick as a crate, and it has not seen any oil for years. */
const doorOpens: SoundDesign = {
  name: "Tresorknacker door",
  seconds: 1.2,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 130],
        [0.4, 190],
        [0.85, 150],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.1],
        [0.05, 0.8],
        [0.7, 0.6],
        [0.86, 0],
      ],
      into: studio.flutter(
        [
          [0, 19],
          [0.85, 44],
        ],
        0.9,
        studio.filter("bandpass", 900, 1.1),
      ),
    });
    studio.strike(materials.barrel, { at: 0.82, pitch: 84, force: 1 });
    studio.strike(materials.iron, { at: 0.82, pitch: 300, force: 0.7 });
  },
};

/** At the safe of whoever was too slow. */
const alarmRings: SoundDesign = {
  name: "Tresorknacker alarm",
  seconds: 1,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    const siren = studio.dirt(3, studio.filter("bandpass", 1300, 0.8));
    for (let half = 0; half < studio.seconds * 2; half++) {
      studio.tone({
        at: half / 2,
        pitch: half % 2 === 0 ? 622 : 466,
        shape: "square",
        volume: [
          [0, 0.02],
          [0.02, 0.6],
          [0.46, 0.55],
          [0.5, 0],
        ],
        into: siren,
      });
    }
  },
};

/** Every tenth mark is longer on the dial, and so it sounds a bit brighter. */
const longMark = 10;
/** The safes stand on the left and on the right. */
const pans = [-0.5, 0.5] as const;

/**
 * Everything follows from what the dials and needles show. The page knows a bit
 * earlier where the lock catches, but until the needle trembles, all marks sound
 * alike.
 */
export function createSafeCrackerSounds(locks: Locks): MinigameSounds {
  const knownCounts = [0, 1].map((position) => locks.countOf(position));

  return {
    designs: [
      dialTicks,
      dialClicks,
      needleTrembles,
      boltCatches,
      boltSprings,
      doorOpens,
      alarmRings,
    ],

    play(speaker, { now, before, own }) {
      const { phase, pawns, winners, seenStep } = now;
      const isPlaying = phase === "PLAYING";
      for (const [position, pan] of pans.entries()) {
        const [pawn, last] = [pawns[position], before.pawns[position]];
        if (!pawn || !last) continue;
        const isLoud = position === own || own < 0;
        const volume = isLoud ? 1 : 0.3;
        const dial = readDial(pawn);
        // Whoever listens to their own lock must not hear the other one.
        const isAudible = isPlaying && isLoud;
        const tremble = isAudible ? locks.trembleOf(position, dial) : 0;
        const mark = Math.floor(dial);
        const hasTurned = mark !== Math.floor(readDial(last));
        if (hasTurned && tremble > 0) {
          speaker.play(dialClicks, {
            pan,
            // The closer, the louder and deeper.
            volume: volume * (0.35 + 0.65 * tremble),
            pitch: 1.35 - 0.35 * tremble,
          });
        } else if (hasTurned) {
          const pitch = mark % longMark === 0 ? 1.3 : 1;
          speaker.play(dialTicks, { pan, volume, pitch });
        }
        if (tremble > 0) {
          speaker.keep(needleTrembles, {
            pan,
            volume: volume * tremble,
            pitch: 0.9 + 0.3 * tremble,
          });
        }
        const hasCaught = isAudible && locks.hasCaughtAt(position, pawn);
        if (hasCaught && !locks.hasCaughtAt(position, last)) {
          speaker.play(boltCatches, { pan, volume });
        }

        const count = locks.countOf(position);
        if (count > (knownCounts[position] ?? 0)) {
          speaker.play(boltSprings, {
            pan,
            volume: isLoud ? 1 : 0.6,
            pitch: 0.94 + 0.06 * count,
          });
        }
        knownCounts[position] = count;
      }

      const interval = locks.findInterval(seenStep);
      const winner = interval?.win.winner ?? winners[0];
      if (winner === undefined || winners.length > 1) return;
      const isLeft = winner === 0;
      const isOpening = interval && !locks.findInterval(before.seenStep);
      if (isOpening) speaker.play(doorOpens, { pan: pans[isLeft ? 0 : 1] });
      // It is quiet again before anybody has to listen to the next lock.
      const isQuiet =
        !interval ||
        (!interval.isLast && interval.stepsPast > safeCracker.breakSteps - 24);
      if (isQuiet && phase !== "RANKING") return;
      speaker.keep(alarmRings, { pan: pans[isLeft ? 1 : 0], volume: 0.6 });
    },
  };
}
