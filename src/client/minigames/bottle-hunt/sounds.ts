import {
  type BottleHuntDetails,
  findLoad,
  findMachines,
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

/** All the small change of a whole tower, and a bell on top. */
const machinePays: SoundDesign = {
  name: "Pfandjagd payout",
  seconds: 1.1,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.bell, { pitch: 1320, force: 0.8, ringing: 0.5 });
    for (let coin = 0; coin < 9; coin++) {
      studio.strike(materials.coin, {
        at: 0.08 + coin * 0.075,
        pitch: studio.between(2100, 2900),
        force: 0.9 - coin * 0.05,
        ringing: 0.6,
      });
    }
    studio.strike(materials.sheet, { at: 0.12, pitch: 420, force: 0.5 });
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
    designs: [picksBottle, towerFalls, machineTakes, machinePays],

    play(speaker, { now, before, own }) {
      const { phase, pawns } = now;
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
        const { customer, count, paid } = machine;
        const pan = panOf(places[index]?.x ?? 0, halfWidth);
        const isMine = (position?: number) => position === own || own < 0;
        if (customer === was.customer && count > was.count) {
          const volume = isMine(customer) ? 1 : 0.45;
          // The higher the number, the higher it sounds.
          const pitch = 0.86 + 0.06 * Math.min(10, count);
          speaker.play(machineTakes, { pan, volume, pitch });
        }
        if (paid && paid.step !== was.paid?.step) {
          const volume = isMine(paid.position) ? 1 : 0.4;
          speaker.play(machinePays, { pan, volume });
        }
      }
    },
  };
}
