import type {
  MarketBellEvent,
  Signal,
} from "../../../shared/minigames/market-bell.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { denied } from "../../sound/effects/board.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";

/** DONG! The only one that counts, and the only one that rings on. */
const bell: SoundDesign = {
  name: "Marktglocke bell",
  seconds: 2.2,
  level: "SIGNAL",
  build(studio) {
    studio.strike(materials.bell, { pitch: 494, force: 1 });
    // The clapper bounces.
    studio.strike(materials.bell, { at: 0.16, pitch: 494, force: 0.25 });
  },
};

/** KLONK. A dented pan, which is over before it began. */
const pan: SoundDesign = {
  name: "Marktglocke pan",
  seconds: 0.5,
  level: "SIGNAL",
  build(studio) {
    // The handle rattles, which also makes it last a bit longer.
    for (const [at, force] of [
      [0, 1],
      [0.045, 0.7],
      [0.085, 0.5],
    ] as const) {
      studio.strike(materials.crackedBell, { at, pitch: 392, force });
    }
    studio.strike(materials.wood, { pitch: 240, force: 0.9 });
  },
};

/** TRÖT. The horn of a scooter that has seen too much rain. */
const horn: SoundDesign = {
  name: "Marktglocke horn",
  seconds: 0.55,
  level: "SIGNAL",
  build(studio) {
    const funnel = studio.filter("bandpass", 1150, 1.4);
    for (const factor of [1, 1.019]) {
      studio.tone({
        pitch: [
          [0, 236 * factor],
          [0.05, 294 * factor],
          [0.36, 286 * factor],
          [0.5, 205 * factor],
        ],
        shape: "sawtooth",
        volume: [
          [0, 0.05],
          [0.012, 1],
          [0.36, 0.8],
          [0.5, 0],
        ],
        into: studio.flutter(46, 0.45, studio.dirt(5, funnel)),
      });
    }
  },
};

const signals: Readonly<Record<Signal, SoundDesign>> = {
  BELL: bell,
  PAN: pan,
  HORN: horn,
};
/** In steps. Whoever sees something later than that has long decided. */
const latest = 8;

/** @param readLog What has happened so far. Never says what comes next. */
export function createMarketBellSounds(
  readLog: () => readonly MarketBellEvent[],
): MinigameSounds {
  let heardCount = 0;
  return {
    designs: [...Object.values(signals), denied],
    // Everybody has to listen closely.
    music: "SILENCE",

    play(speaker, { now: { seenStep } }) {
      const log = readLog();
      const seen = log.filter(({ step }) => step <= seenStep);
      for (const event of seen.slice(heardCount)) {
        if (seenStep - event.step > latest) continue;
        if ("signal" in event) speaker.play(signals[event.signal]);
        else if (!("winner" in event)) speaker.play(denied);
      }
      heardCount = seen.length;
    },
  };
}
