import {
  loadingRamp as rules,
  type Ramp,
} from "../../../shared/minigames/loading-ramp.ts";
import { hasFallen } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import { findRoof, findTruckOffset } from "./truck-ways.ts";

/** A diesel, gravel, and a horn that somebody has sat on. */
const truckBacksUp: SoundDesign = {
  name: "Rampensau truck backs up",
  seconds: 1,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    const steady = (volume: number) =>
      [
        [0, volume],
        [studio.seconds, volume],
      ] as const;
    const engine = studio.dirt(4, studio.filter("lowpass", 900));
    for (const [pitch, volume] of [
      [47, 0.8],
      [94, 0.6],
      [188, 0.3],
    ] as const) {
      studio.tone({
        pitch,
        shape: "sawtooth",
        volume: steady(volume),
        into: engine,
      });
    }
    studio.noise({
      volume: steady(0.4),
      into: studio.flutter(19, 0.7, studio.filter("bandpass", 1700, 0.8)),
    });
    const horn = studio.filter("bandpass", 800, 1);
    for (let honk = 0; honk < studio.seconds * 2; honk++) {
      studio.tone({
        at: honk / 2,
        pitch: honk % 2 === 0 ? 392 : 330,
        shape: "square",
        volume: [
          [0, 0],
          [0.02, 0.5],
          [0.2, 0.45],
          [0.25, 0],
        ],
        into: horn,
      });
    }
  },
};

/** Too much power for one platform, and for whoever still stands on it. */
const truckSetsOff: SoundDesign = {
  name: "Rampensau truck sets off",
  seconds: 1.9,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    const engine = studio.dirt(7, studio.filter("lowpass", 1700));
    for (const [ratio, volume] of [
      [1, 1],
      [2.01, 0.6],
      [4.03, 0.3],
    ] as const) {
      studio.tone({
        pitch: [
          [0, 38 * ratio],
          [0.75, 96 * ratio],
          [0.85, 66 * ratio],
          [1.85, 118 * ratio],
        ],
        shape: "sawtooth",
        volume: [
          [0, 0.7 * volume],
          [0.08, volume],
          [0.9, 0.7 * volume],
          [1.85, 0],
        ],
        into: engine,
      });
    }
    studio.strike(materials.sheet, { pitch: 240, force: 0.9, ringing: 0.6 });
  },
};

/** Up at once, and somebody stumbles out. */
const gateOpens: SoundDesign = {
  name: "Rampensau gate",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    for (let slat = 0; slat < 9; slat++) {
      studio.strike(materials.sheet, {
        at: slat * 0.032,
        pitch: 300 + slat * 34,
        force: 0.7,
        ringing: 0.14,
      });
    }
    studio.strike(materials.iron, { at: 0.3, pitch: 460, force: 0.8 });
  },
};

/** A free ride, on thin sheet metal. */
const landsOnCab: SoundDesign = {
  name: "Rampensau roof of a cab",
  seconds: 0.7,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 205, force: 1 });
    studio.strike(materials.body, { pitch: 130, force: 0.8 });
    // The dent comes out again by itself.
    studio.strike(materials.sheet, { at: 0.24, pitch: 290, force: 0.6 });
  },
};

/** The light swings over to somebody else. */
const newLeader: SoundDesign = {
  name: "Rampensau new leader",
  seconds: 0.9,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.iron, { pitch: 400, force: 0.9, ringing: 0.2 });
    for (const [at, pitch] of [
      [0.08, 523],
      [0.19, 659],
      [0.3, 1046],
    ] as const) {
      studio.strike(materials.bell, { at, pitch, force: 0.7, ringing: 0.3 });
    }
  },
};

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 8;
/** Further away than this, nobody sees a truck. */
const outOfSight = 13;
/** Until whoever falls hits the roof, in seconds. */
const slipSeconds = 0.12;
/** In front of the edge, there may be a truck below. */
const nearFront = rules.bayDepth / 2 - 0.1;
/** Whoever is further out than this did not fall, a truck took them along. */
const farOut = rules.bayDepth / 2 + 0.9;

export function createLoadingRampSounds(ramp: Ramp): MinigameSounds {
  let { leader } = ramp;

  return {
    designs: [truckBacksUp, truckSetsOff, gateOpens, landsOnCab, newLeader],

    play(speaker, { now, before, own }) {
      const { phase, step, pawns } = now;
      if (phase !== "PLAYING") return;
      for (const [index, haul] of ramp.details.hauls.entries()) {
        const offset = findTruckOffset(haul, step);
        const pan = panOf(ramp.findBayX(haul.bay), halfWidth);
        const isBackingUp = offset < findTruckOffset(haul, step - 1);
        if (isBackingUp && offset < outOfSight) {
          speaker.keep(truckBacksUp, {
            pan,
            volume: 1 - (0.7 * offset) / outOfSight,
            voice: index,
          });
        }
        if (haul.kind === "LEAVE" && hasPassed(haul.step, before.step, step)) {
          speaker.play(truckSetsOff, { pan });
        }
      }

      for (const [position, pawn] of pawns.entries()) {
        const last = before.pawns[position];
        if (!last) continue;
        const place = {
          pan: panOf(pawn.x, halfWidth),
          volume: position === own || own < 0 ? 1 : 0.7,
        };
        const [isDown, wasDown] = [hasFallen(pawn), hasFallen(last)];
        if (wasDown && !isDown) speaker.play(gateOpens, place);
        if (!isDown || wasDown) continue;
        const isInFront = pawn.z > nearFront && pawn.z <= farOut;
        if (isInFront && findRoof(ramp, pawn.x, step)) {
          speaker.play(landsOnCab, { ...place, delay: slipSeconds });
        }
      }

      const wasLeading = leader;
      ({ leader } = ramp);
      if (leader === undefined || leader === wasLeading) return;
      speaker.play(newLeader, {
        pan: panOf(pawns[leader]?.x ?? 0, halfWidth),
        // Whoever stands in the light has to know that everybody comes for them.
        pitch: leader === own ? 1.12 : 1,
      });
    },
  };
}
