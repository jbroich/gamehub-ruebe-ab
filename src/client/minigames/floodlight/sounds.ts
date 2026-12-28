import {
  countGuards,
  floodlight as rules,
  readBeam,
  readThief,
} from "../../../shared/minigames/floodlight.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** A motor below the lamp, and the lamp itself. */
const lampTurns: SoundDesign = {
  name: "Flutlicht lamp turns",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    const housing = studio.flutter(12, 0.3, studio.filter("bandpass", 620, 1));
    for (const [pitch, volume] of [
      [100, 0.9],
      [200, 0.6],
      [401, 0.35],
    ] as const) {
      studio.tone({
        pitch,
        shape: "sawtooth",
        volume: [
          [0, volume],
          [studio.seconds, volume],
        ],
        into: housing,
      });
    }
  },
};

/** Out of the light! Gets higher the less time is left. */
const lightBurns: SoundDesign = {
  name: "Flutlicht in the light",
  seconds: 0.6,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    for (const [pitch, volume] of [
      [440, 1],
      [660, 0.5],
    ] as const) {
      studio.tone({
        pitch,
        shape: "triangle",
        volume: [
          [0, volume],
          [studio.seconds, volume],
        ],
        into: studio.flutter(15, 0.85),
      });
    }
  },
};

/** Nothing but white, and small birds that nobody else can see. */
const blinds: SoundDesign = {
  name: "Flutlicht blinded",
  seconds: 1.05,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.glass, { pitch: 1500, force: 1, ringing: 0.3 });
    studio.strike(materials.iron, { pitch: 330, force: 1, ringing: 0.35 });
    studio.noise({
      volume: [
        [0, 1],
        [0.14, 0],
      ],
      into: studio.filter("bandpass", 2300, 0.6),
    });
    studio.tone({
      at: 0.1,
      pitch: [
        [0, 1050],
        [0.85, 420],
      ],
      shape: "triangle",
      volume: [
        [0, 0.2],
        [0.05, 0.8],
        [0.88, 0],
      ],
      vibrato: { perSecond: 8, depth: 0.09 },
    });
  },
};

/** A crate full of truffles, and nobody has seen anything. */
const picksCrate: SoundDesign = {
  name: "Flutlicht crate",
  seconds: 0.4,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 230, force: 0.9 });
    studio.strike(materials.wood, { at: 0.07, pitch: 330, force: 0.7 });
    for (const [at, pitch] of [
      [0.12, 190],
      [0.17, 230],
      [0.23, 205],
    ] as const) {
      studio.strike(materials.body, { at, pitch, force: 0.4, ringing: 0.4 });
    }
  },
};

/** One more on the cart, and it is not coming back. */
const crateIsSafe: SoundDesign = {
  name: "Flutlicht crate on the cart",
  seconds: 0.95,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.wood, { pitch: 180, force: 1 });
    studio.strike(materials.barrel, { pitch: 135, force: 0.6, ringing: 0.6 });
    for (const [at, pitch] of [
      [0.1, 659],
      [0.21, 988],
    ] as const) {
      studio.strike(materials.bell, { at, pitch, force: 0.8, ringing: 0.3 });
    }
  },
};

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 8;
/** Slower than this, in meters per second, a light stands still. */
const slowest = 0.4;
/** Whoever only runs through the edge of a light does not hear it. In steps. */
const leastLit = 2;

/** Everything follows from the pawns, so it is heard when it is seen. */
export function createFloodlightSounds(): MinigameSounds {
  return {
    designs: [lampTurns, lightBurns, blinds, picksCrate, crateIsSafe],

    play(speaker, { now, before, own }) {
      const { phase, pawns } = now;
      if (phase !== "PLAYING") return;
      const guardCount = countGuards(pawns.length);
      for (const [position, pawn] of pawns.entries()) {
        const last = before.pawns[position];
        if (!last) continue;
        if (position < guardCount) {
          const { x, velocityX, velocityZ } = readBeam(pawn);
          const speed = Math.hypot(velocityX, velocityZ);
          if (speed < slowest) continue;
          const share = Math.min(1, speed / rules.light.speed);
          speaker.keep(lampTurns, {
            pan: panOf(x, halfWidth),
            volume: 0.4 + 0.6 * share,
            pitch: 0.8 + 0.3 * share,
            voice: position,
          });
          continue;
        }
        const [thief, was] = [readThief(pawn), readThief(last)];
        const pan = panOf(pawn.x, halfWidth);
        const volume = position === own || own < 0 ? 1 : 0.4;
        if (thief.litSteps >= leastLit) {
          const share = Math.min(1, thief.litSteps / rules.catchSteps);
          speaker.keep(lightBurns, {
            pan,
            volume: volume * (0.4 + 0.6 * share),
            pitch: 0.7 + 1.1 * share,
            voice: position,
          });
        }
        const isCaught = thief.caughtSteps > 0 && was.caughtSteps === 0;
        const loud = { pan, volume: Math.max(0.65, volume) };
        if (isCaught) speaker.play(blinds, loud);
        else if (was.hasLoot && !thief.hasLoot) speaker.play(crateIsSafe, loud);
        if (thief.hasLoot && !was.hasLoot) {
          speaker.play(picksCrate, { pan, volume });
        }
      }
    },
  };
}
