import {
  type Canal,
  type ObstacleKind,
  type SewerObstacle,
} from "../../../shared/minigames/sewer.ts";
import { hasFallen } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { splash } from "../../sound/effects/water.ts";
import { materials } from "../../sound/materials.ts";
import {
  type MinigameSounds,
  trackMusic,
} from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** Iron on broth, and an echo that nobody asked for. */
const coverRides: SoundDesign = {
  name: "Kanalratte ride",
  seconds: 2,
  level: "BACKGROUND",
  isLoop: true,
  build(studio) {
    const steady = (volume: number) =>
      [
        [0, volume],
        [studio.seconds, volume],
      ] as const;
    studio.noise({
      volume: steady(1),
      into: studio.flutter(3.5, 0.5, studio.filter("bandpass", 780, 0.6)),
    });
    studio.noise({
      volume: steady(0.35),
      into: studio.flutter(9, 0.8, studio.filter("bandpass", 2900, 1.2)),
    });
    for (const pitch of [311, 467]) {
      studio.tone({
        pitch,
        volume: steady(0.05),
        into: studio.flutter(5.5, 0.9),
      });
    }
  },
};

/** Something wide goes by, right above the head or right below the feet. */
const pipePasses: SoundDesign = {
  name: "Kanalratte pipe",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.1],
        [0.06, 1],
        [0.36, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 1700],
          [0.35, 380],
        ],
        1.1,
      ),
    });
    studio.strike(materials.barrel, {
      at: 0.04,
      pitch: 150,
      force: 0.5,
      ringing: 0.6,
    });
  },
};

const beamPasses: SoundDesign = {
  name: "Kanalratte beam",
  seconds: 0.4,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.1],
        [0.05, 0.9],
        [0.3, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 1200],
          [0.3, 300],
        ],
        1,
      ),
    });
    studio.strike(materials.wood, { at: 0.03, pitch: 190, force: 0.7 });
  },
};

/** It does not move, it only sweats. */
const fatbergPasses: SoundDesign = {
  name: "Kanalratte fatberg",
  seconds: 0.45,
  level: "ACTION",
  build(studio) {
    for (const [at, pitch] of [
      [0, 170],
      [0.09, 230],
      [0.2, 150],
    ] as const) {
      studio.tone({
        at,
        pitch: [
          [0, pitch],
          [0.09, pitch * 2.1],
        ],
        volume: [
          [0, 0.05],
          [0.03, 1],
          [0.11, 0],
        ],
        into: studio.dirt(2),
      });
    }
  },
};

/** Three rats on a plank, and all of them have an opinion. */
const ratsPass: SoundDesign = {
  name: "Kanalratte rats",
  seconds: 0.55,
  level: "ACTION",
  build(studio) {
    for (const [at, pitch] of [
      [0, 2100],
      [0.09, 2650],
      [0.15, 1900],
      [0.26, 2400],
      [0.35, 2900],
    ] as const) {
      studio.tone({
        at,
        pitch: [
          [0, pitch * 0.8],
          [0.025, pitch * 1.15],
          [0.07, pitch * 0.9],
        ],
        shape: "triangle",
        volume: [
          [0, 0.05],
          [0.012, 0.8],
          [0.075, 0],
        ],
        vibrato: { perSecond: 38, depth: 0.05 },
      });
    }
  },
};

/** The cover rings, because somebody did not duck. */
const coverRings: SoundDesign = {
  name: "Kanalratte bump",
  seconds: 0.9,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.iron, { pitch: 392, force: 1, ringing: 1.5 });
    studio.strike(materials.sheet, { pitch: 262, force: 0.7, ringing: 0.6 });
    studio.strike(materials.wood, { pitch: 205, force: 1 });
  },
};

const passing: Readonly<Record<ObstacleKind, SoundDesign>> = {
  PIPE: pipePasses,
  BEAM: beamPasses,
  FATBERG: fatbergPasses,
  RATS: ratsPass,
};
/** In meters per second, how fast the ride is as it was recorded. */
const recordedSpeed = 10;

export function createSewerSounds(canal: Canal): MinigameSounds {
  const findPan = (x: number) => panOf(x, canal.halfWidth + 1);
  /** Whatever has reached the row of the own figure. */
  const listPassed = (obstacles: readonly SewerObstacle[], z: number) =>
    obstacles.filter((obstacle) => obstacle.z >= z);

  return {
    designs: [coverRides, ...Object.values(passing), coverRings, splash],
    music: trackMusic,
    // Nobody walks on a manhole cover.
    hasSteps: false,

    play(speaker, { now, before, own }) {
      const { step, pawns } = now;
      for (const [position, pawn] of pawns.entries()) {
        const last = before.pawns[position];
        if (!last || hasFallen(last)) continue;
        const pan = findPan(last.x);
        const volume = position === own ? 1 : 0.6;
        if (hasFallen(pawn)) speaker.play(splash, { pan, volume });
        else if (pawn.velocityZ > 0 && last.velocityZ <= 0) {
          speaker.play(coverRings, { pan, volume });
        }
      }
      if (step === 0) return;
      const pace = canal.speedAt(Math.ceil(step)) / recordedSpeed;
      speaker.keep(coverRides, {
        pitch: 0.7 + 0.35 * pace,
        volume: Math.min(1.3, 0.5 + 0.5 * pace) * Math.min(1, step / 20),
      });
      if (step >= canal.endsAt) return;
      const ownZ = pawns[own]?.z ?? 0;
      const beforePassed = listPassed(canal.obstaclesAt(before.step), ownZ);
      for (const { id, kind, x } of listPassed(canal.obstaclesAt(step), ownZ)) {
        if (beforePassed.some((obstacle) => obstacle.id === id)) continue;
        // The pipes and beams go from wall to wall.
        const pan = kind === "PIPE" || kind === "BEAM" ? 0 : findPan(x);
        speaker.play(passing[kind], { pan, volume: 0.8 });
      }
    },
  };
}
