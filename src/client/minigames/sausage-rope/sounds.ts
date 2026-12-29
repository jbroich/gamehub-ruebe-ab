import { findSwing, type Row } from "../../../shared/minigames/sausage-rope.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import { findHandX, findPlaceOf, findSweeps } from "./chain.ts";
import { HitWatch } from "./hit-watch.ts";

/** Forty kilos of sausage meet the tiles. Whoever listens hears the beat. */
const chainSlaps: SoundDesign = {
  name: "Wurstspringen slap",
  seconds: 0.42,
  level: "EVENT",
  build(studio) {
    // Not all of them arrive at the same time.
    for (const [at, pitch, force] of [
      [0, 236, 1],
      [0.014, 330, 0.8],
      [0.03, 285, 0.7],
      [0.05, 410, 0.45],
    ] as const) {
      studio.strike(materials.body, { at, pitch, force, ringing: 0.9 });
    }
    studio.noise({
      volume: [
        [0, 1],
        [0.03, 0.4],
        [0.13, 0],
      ],
      into: studio.filter("bandpass", 1500, 0.6),
    });
    studio.tone({
      pitch: [
        [0, 300],
        [0.07, 130],
      ],
      volume: [
        [0, 0.6],
        [0.2, 0],
      ],
      into: studio.dirt(2),
    });
  },
};

/** The air makes room for them. The faster they come, the louder. */
const chainSwings: SoundDesign = {
  name: "Wurstspringen swing",
  seconds: 2,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    const steady = (volume: number) =>
      [
        [0, volume],
        [studio.seconds, volume],
      ] as const;
    studio.noise({
      volume: steady(1),
      into: studio.flutter(4, 0.35, studio.filter("bandpass", 640, 1)),
    });
    studio.noise({
      volume: steady(0.35),
      into: studio.flutter(11, 0.6, studio.filter("bandpass", 1900, 1.4)),
    });
  },
};

/** It hangs up there, and the cooks grin. */
const chainHesitates: SoundDesign = {
  name: "Wurstspringen hesitates",
  seconds: 0.7,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 330],
        [0.12, 520],
        [0.6, 610],
      ],
      volume: [
        [0, 0],
        [0.05, 0.9],
        [0.4, 0.6],
        [0.66, 0],
      ],
      vibrato: { perSecond: 13, depth: 0.05 },
      shape: "triangle",
    });
    for (let creak = 0; creak < 6; creak++) {
      studio.strike(materials.wood, {
        at: creak * 0.075,
        pitch: 380 + creak * 34,
        force: 0.35,
        ringing: 0.3,
      });
    }
  },
};

/** Meat meets vegetable, and the vegetable leaves. */
const sweptAway: SoundDesign = {
  name: "Wurstspringen swept away",
  seconds: 1.15,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.body, { pitch: 150, force: 1 });
    studio.noise({
      volume: [
        [0, 1],
        [0.06, 0],
      ],
      into: studio.filter("bandpass", 1700, 0.6),
    });
    // Up, over, and down again.
    studio.tone({
      at: 0.04,
      pitch: [
        [0, 240],
        [0.42, 940],
        [1.05, 260],
      ],
      volume: [
        [0, 0.7],
        [0.4, 0.8],
        [1.05, 0],
      ],
      vibrato: {
        perSecond: 11,
        depth: [
          [0, 0.02],
          [1.05, 0.09],
        ],
      },
      shape: "triangle",
    });
  },
};

/** The other hand has been idle for long enough. */
const secondJoins: SoundDesign = {
  name: "Wurstspringen second chain",
  seconds: 0.95,
  level: "EVENT",
  build(studio) {
    for (const [at, pitch] of [
      [0, 392],
      [0.16, 392],
      [0.32, 587],
    ] as const) {
      studio.tone({
        at,
        pitch,
        shape: "sawtooth",
        volume: [
          [0, 0.8],
          [0.09, 0.6],
          [at === 0.32 ? 0.55 : 0.13, 0],
        ],
        into: studio.dirt(3, studio.filter("lowpass", 1900, 0.8)),
      });
    }
  },
};

/** In meters per step. That is how fast the last ones are on the ground. */
const fastest = 0.5;

export function createSausageRopeSounds(row: Row): MinigameSounds {
  const halfWidth = findHandX(row.details.figureCount);
  const hits = new HitWatch();
  return {
    designs: [chainSlaps, chainSwings, chainHesitates, sweptAway, secondJoins],

    play(speaker, { now, before, own }) {
      const { seenStep, pawns, phase } = now;
      for (const { position } of hits.look(pawns)) {
        speaker.play(sweptAway, {
          pan: panOf(pawns[position]?.x ?? 0, halfWidth),
          pitch: 0.92 + 0.05 * position,
          volume: position === own ? 1 : 0.7,
        });
      }
      if (phase !== "PLAYING") return;
      const { details } = row;
      for (const { chain } of findSweeps(details, before.seenStep, seenStep)) {
        speaker.play(chainSlaps, { pitch: chain === 0 ? 1 : 1.22 });
      }
      for (const chain of [0, 1] as const) {
        const swing = findSwing(details, chain, seenStep);
        if (!swing) continue;
        const { topAt, isFirst, from, fall, rests } = swing;
        const hasPassed = (step: number) =>
          step > before.seenStep && step <= seenStep;
        if (isFirst && chain === 1 && hasPassed(from)) {
          speaker.play(secondJoins);
        }
        // Only once it really hangs there, and not when it just passes the top.
        const isHanging = !fall || fall.from > topAt + 2;
        if (!isFirst && !rests && isHanging && hasPassed(topAt + 2)) {
          speaker.play(chainHesitates);
        }
        const place = findPlaceOf(details, chain, seenStep);
        const last = findPlaceOf(details, chain, seenStep - 1);
        const way = Math.hypot(
          place.depth - last.depth,
          place.height - last.height,
        );
        const speed = Math.min(1, way / fastest);
        if (place.bulge < 1 || speed < 0.08) continue;
        speaker.keep(chainSwings, {
          voice: chain,
          volume: speed ** 1.3,
          pitch: 0.7 + 0.6 * speed + 0.15 * chain,
        });
      }
    },
  };
}
