import {
  isLying,
  type Jar,
  pickleJar as rules,
} from "../../../shared/minigames/pickle-jar.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { splash } from "../../sound/effects/water.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** One hand after the other, and none of it helps much. */
const paddles: SoundDesign = {
  name: "Gurkenglas paddling",
  seconds: 1.2,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    for (let stroke = 0; stroke < studio.seconds / 0.3; stroke++) {
      const at = stroke * 0.3;
      const isLeft = stroke % 2 === 0;
      studio.noise({
        at,
        volume: [
          [0, 0.1],
          [0.05, 1],
          [0.2, 0],
        ],
        into: studio.filter("bandpass", isLeft ? 1700 : 1350, 0.8),
      });
      const pitch = isLeft ? 620 : 480;
      studio.tone({
        at: at + 0.09,
        pitch: [
          [0, pitch],
          [0.05, pitch * 1.7],
        ],
        volume: [
          [0, 0],
          [0.01, 0.5],
          [0.06, 0],
        ],
      });
    }
  },
};

/** Fresh, crunchy, and about to be two halves. */
const sliceCracks: SoundDesign = {
  name: "Gurkenglas slice cracks",
  seconds: 0.45,
  level: "EVENT",
  build(studio) {
    for (const [at, pitch, volume] of [
      [0, 1500, 1],
      [0.07, 2100, 0.7],
      [0.12, 1200, 0.9],
      [0.23, 1800, 0.5],
    ] as const) {
      studio.noise({
        at,
        volume: [
          [0, volume],
          [0.06, 0],
        ],
        into: studio.flutter(95, 0.8, studio.filter("bandpass", pitch, 1)),
      });
    }
    studio.strike(materials.wood, { pitch: 280, force: 0.8, ringing: 0.6 });
  },
};

/** Down it goes, and what was below it comes up. */
const sliceSinks: SoundDesign = {
  name: "Gurkenglas slice goes down",
  seconds: 0.95,
  level: "ACTION",
  build(studio) {
    for (let bubble = 0; bubble < 9; bubble++) {
      const pitch = 420 - bubble * 26 + (bubble % 3) * 60;
      studio.tone({
        at: bubble * 0.085,
        pitch: [
          [0, pitch],
          [0.08, pitch * 1.8],
        ],
        volume: [
          [0, 0.2],
          [0.02, 1 - bubble * 0.09],
          [0.1, 0],
        ],
      });
    }
  },
};

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 8;
/** Slower than this, in meters per second, somebody only floats. */
const slowest = 0.3;

export function createPickleJarSounds(jar: Jar): MinigameSounds {
  /** Those who lie in the vinegar have no feet to put down. */
  const lying = new Set<number>();

  return {
    designs: [paddles, splash, sliceCracks, sliceSinks],
    hasSteps: (position) => !lying.has(position),

    play(speaker, { now, before, own }) {
      const { phase, step, pawns } = now;
      for (const [position, pawn] of pawns.entries()) {
        if (isLying(pawn)) lying.add(position);
        else lying.delete(position);
        const last = before.pawns[position];
        if (!last || phase !== "PLAYING") continue;
        const place = {
          pan: panOf(pawn.x, halfWidth),
          volume: position === own || own < 0 ? 1 : 0.5,
        };
        // Whoever hops in the vinegar does not fall in again every time.
        if (pawn.isWet && !last.isWet) speaker.play(splash, place);
        const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
        if (!isLying(pawn) || speed < slowest) continue;
        speaker.keep(paddles, { ...place, voice: position });
      }
      if (phase !== "PLAYING") return;

      for (const { index, x, radius, isUnder } of jar.slicesAt(step)) {
        const pan = panOf(x, halfWidth);
        const pitch = 1.25 / radius;
        // Which slice falls apart when follows from the seed, so the page knows
        // it from the start. Everybody else sees it once the slice turns soft.
        const softAt = (jar.lossSteps[index] ?? 0) - rules.softSteps;
        if (hasPassed(softAt, before.step, step)) {
          speaker.play(sliceCracks, { pan, pitch });
        }
        const wasUnder = jar.sliceAt(index, before.step).isUnder;
        if (isUnder && !wasUnder) speaker.play(sliceSinks, { pan, pitch });
      }
    },
  };
}
