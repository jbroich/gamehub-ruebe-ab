import {
  dockOf,
  findSpout,
  isRunningOut,
  isWashed,
  joints,
  pipeBurst as rules,
  type PipeBurstDetails,
  readNetwork,
} from "../../../shared/minigames/pipe-burst.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { splash } from "../../sound/effects/water.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** Under the ceiling, on a rail that has never seen any grease. */
const spoutSqueaks: SoundDesign = {
  name: "Rohrbruch spout",
  seconds: 0.8,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    // Two wheels, and each of them complains in its own way.
    for (let turn = 0; turn < studio.seconds / 0.4; turn++) {
      for (const [at, pitch, volume] of [
        [0, 1180, 1],
        [0.2, 940, 0.7],
      ] as const) {
        studio.tone({
          at: turn * 0.4 + at,
          pitch: [
            [0, pitch],
            [0.08, pitch * 1.22],
            [0.16, pitch * 1.05],
          ],
          shape: "triangle",
          volume: [
            [0, 0],
            [0.05, volume],
            [0.17, 0],
          ],
          into: studio.flutter(47, 0.4),
        });
      }
    }
    studio.noise({
      volume: [
        [0, 0.25],
        [studio.seconds, 0.25],
      ],
      into: studio.flutter(10, 0.7, studio.filter("bandpass", 900, 1)),
    });
  },
};

/** All of it out of an open end, right into the cellar. */
const waterShoots: SoundDesign = {
  name: "Rohrbruch water shoots out",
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
      into: studio.flutter(6.5, 0.25, studio.filter("bandpass", 1300, 0.5)),
    });
    studio.noise({
      volume: steady(0.5),
      into: studio.flutter(17, 0.35, studio.filter("bandpass", 3600, 0.7)),
    });
  },
};

/** The same water where it belongs, at least for one of the teams. */
const tankGurgles: SoundDesign = {
  name: "Rohrbruch tank",
  seconds: 1.5,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.35],
        [studio.seconds, 0.35],
      ],
      into: studio.flutter(4, 0.4, studio.filter("bandpass", 520, 0.9)),
    });
    for (let bubble = 0; bubble < studio.seconds * 12; bubble++) {
      const pitch = 260 + ((bubble * 7) % 11) * 34;
      studio.tone({
        at: bubble / 12,
        pitch: [
          [0, pitch],
          [0.07, pitch * 1.9],
        ],
        volume: [
          [0, 0],
          [0.015, 0.7],
          [0.08, 0],
        ],
      });
    }
  },
};

/** Cast iron over a stone floor. Runs as fast as the pipe swings. */
const pipeGrinds: SoundDesign = {
  name: "Rohrbruch pipe grinds",
  seconds: 1,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [studio.seconds, 1],
      ],
      into: studio.flutter(34, 0.8, studio.filter("bandpass", 800, 1)),
    });
    studio.tone({
      pitch: 131,
      shape: "sawtooth",
      volume: [
        [0, 0.6],
        [studio.seconds, 0.6],
      ],
      into: studio.flutter(17, 0.9, studio.filter("bandpass", 1100, 1.1)),
    });
  },
};

/** Into the drain, and there it lies. */
const pipeDocks: SoundDesign = {
  name: "Rohrbruch pipe in the drain",
  seconds: 0.7,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 122, force: 1, ringing: 1 });
    studio.strike(materials.iron, { pitch: 285, force: 0.9, ringing: 0.4 });
    studio.strike(materials.wood, { at: 0.02, pitch: 165, force: 0.7 });
  },
};

/** The pipes above everybody cough. After this, nothing follows. */
const lastWater: SoundDesign = {
  name: "Rohrbruch last water",
  seconds: 1.15,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    for (const [at, pitch] of [
      [0, 392],
      [0.22, 392],
      [0.44, 294],
    ] as const) {
      studio.strike(materials.iron, { at, pitch, force: 1, ringing: 0.6 });
      studio.strike(materials.barrel, { at, pitch: pitch / 2, force: 0.7 });
    }
  },
};

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 8;
/** Slower than this, in half swings per second, a pipe does not move. */
const slowestSwing = 0.05;
const fastestSwing = 1.6;
/** Whoever slips out of the water for a moment is not soaked once more. */
const shortestBath = 0.7 * stepsPerSecond;
/** A pipe that trembles at its drain only lands there once. */
const shortestDock = 0.4 * stepsPerSecond;

export function createPipeBurstSounds(
  readDetails: () => PipeBurstDetails,
): MinigameSounds {
  /** In which step everybody was in the water the last time. */
  const wetAt = new Map<number, number>();
  const dockedAt = new Map<number, number>();
  let isWarned = false;

  return {
    designs: [
      spoutSqueaks,
      waterShoots,
      tankGurgles,
      pipeGrinds,
      pipeDocks,
      lastWater,
      splash,
    ],

    play(speaker, { now, before, own }) {
      const { phase, step, pawns } = now;
      if (phase !== "PLAYING") return;
      const details = readDetails();
      const { place, pipe, next } = findSpout(details, step);
      const pipeDistance = (joints[1]?.x ?? 0) - (joints[0]?.x ?? 0);
      const spoutX = (joints[0]?.x ?? 0) + place * pipeDistance;
      if (place !== findSpout(details, step - 1).place) {
        speaker.keep(spoutSqueaks, { pan: panOf(spoutX, halfWidth) });
      }
      const isLast =
        details.stops.length === rules.stopCount && next === undefined;
      if (isLast && pipe !== undefined && !isWarned) {
        isWarned = true;
        speaker.play(lastWater, { pan: panOf(spoutX, halfWidth) });
      }

      const [network, last] = [readNetwork(pawns), readNetwork(before.pawns)];
      const elapsed = Math.max(1, step - before.step);
      for (const [index, swing] of network.swings.entries()) {
        const was = last.swings[index] ?? swing;
        const dock = dockOf(swing);
        const isWet = isRunningOut(network.waters[index] ?? 0);
        const x = (joints[index]?.x ?? 0) + swing * 1.4;
        const pan = panOf(x, halfWidth);
        const pace = (Math.abs(swing - was) * stepsPerSecond) / elapsed;
        if (pace > slowestSwing) {
          const share = Math.min(1, pace / fastestSwing);
          speaker.keep(pipeGrinds, {
            pan,
            volume: 0.35 + 0.65 * share,
            pitch: 0.75 + 0.5 * share,
            voice: index,
          });
        }
        if (isWet && dock === 0) {
          speaker.keep(waterShoots, { pan, voice: index });
        }
        if (isWet && dock !== 0) {
          const tank = network.tanks[dock < 0 ? 0 : 1];
          speaker.keep(tankGurgles, {
            pan: 0.6 * dock,
            // As in every bottle: the fuller, the higher.
            pitch: 0.8 + tank / 160,
            voice: index,
          });
        }
        if (dock !== 0 && dockOf(was) !== dock) {
          const since = step - (dockedAt.get(index) ?? -Infinity);
          dockedAt.set(index, step);
          if (since < shortestDock) continue;
          speaker.play(pipeDocks, { pan, volume: isWet ? 1 : 0.6 });
        }
      }

      for (const [position, pawn] of pawns.entries()) {
        if (!isWashed(pawn)) continue;
        const since = step - (wetAt.get(position) ?? -Infinity);
        wetAt.set(position, step);
        if (since < shortestBath) continue;
        speaker.play(splash, {
          pan: panOf(pawn.x, halfWidth),
          volume: position === own || own < 0 ? 1 : 0.6,
          pitch: 1.1,
        });
      }
    },
  };
}
