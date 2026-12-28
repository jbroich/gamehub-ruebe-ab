import {
  countWater,
  findTurn,
  loadOf,
  pipeBurst as rules,
  type PipeBurstDetails,
  readStruggle,
  readSwing,
} from "../../../shared/minigames/pipe-burst.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { splash } from "../../sound/effects/water.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** It never stops. The higher the pressure, the higher it hisses. */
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

/** A whole vegetable against a whole pipe. Both of them are hollow. */
const pipeRammed: SoundDesign = {
  name: "Rohrbruch ram",
  seconds: 0.8,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 147, force: 1, ringing: 1.2 });
    studio.strike(materials.iron, { pitch: 392, force: 0.8, ringing: 0.7 });
    studio.strike(materials.body, { pitch: 190, force: 0.9 });
  },
};

/** Over the rim of a tank, and at the same moment, it bursts. */
const pipeLands: SoundDesign = {
  name: "Rohrbruch pipe over a tank",
  seconds: 1.1,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 122, force: 1, ringing: 1 });
    studio.strike(materials.iron, { pitch: 285, force: 0.9, ringing: 0.4 });
    studio.strike(materials.wood, { at: 0.02, pitch: 165, force: 0.7 });
    studio.noise({
      at: 0.05,
      volume: [
        [0, 0],
        [0.06, 1.6],
        [0.9, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 3200],
          [0.8, 700],
        ],
        0.6,
      ),
    });
  },
};

/** The pipes above everybody cough. From now on, there is more in them. */
const pressureRises: SoundDesign = {
  name: "Rohrbruch more pressure",
  seconds: 1.15,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    for (const [at, pitch] of [
      [0, 294],
      [0.22, 294],
      [0.44, 392],
    ] as const) {
      studio.strike(materials.iron, { at, pitch, force: 1, ringing: 0.6 });
      studio.strike(materials.barrel, { at, pitch: pitch / 2, force: 0.7 });
    }
  },
};

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 8;
/** Slower than this, in half swings per second, nobody hears it move. */
const slowestSwing = 0.05;
const fastestSwing = 1.2;
/** A page guesses what the others do, and may be wrong for a moment. */
const shortestPause = 0.3 * stepsPerSecond;

export function createPipeBurstSounds(
  readDetails: () => PipeBurstDetails,
): MinigameSounds {
  /** In which step everybody rammed the pipe the last time, or got wet. */
  const rammedAt = new Map<number, number>();
  const wetAt = new Map<number, number>();
  const isNews = (
    last: Map<number, number>,
    position: number,
    step: number,
  ) => {
    const since = step - (last.get(position) ?? -Infinity);
    if (since >= shortestPause) last.set(position, step);
    return since >= shortestPause;
  };

  return {
    designs: [
      waterShoots,
      tankGurgles,
      pipeGrinds,
      pipeRammed,
      pipeLands,
      pressureRises,
      splash,
    ],

    play(speaker, { now, before, own }) {
      const { phase, step, pawns } = now;
      if (phase !== "PLAYING") return;
      const details = readDetails();
      const turn = findTurn(details, step);
      const past = findTurn(details, before.step);
      const [swing, was] = [readSwing(pawns), readSwing(before.pawns)];
      const pan = panOf(swing * 4, halfWidth);

      if (turn.state === "GUSHING") {
        const water = countWater(details, turn.side, step);
        speaker.keep(tankGurgles, {
          pan: 0.7 * turn.side,
          // As in every bottle: the fuller, the higher.
          pitch: 0.8 + (0.6 * water) / rules.fullTank,
        });
      } else {
        const pressure = Math.max(1, loadOf(turn.count));
        speaker.keep(waterShoots, {
          pan,
          volume: 0.35 + 0.1 * pressure,
          pitch: 0.9 + 0.12 * pressure,
        });
      }
      const elapsed = Math.max(1, step - before.step);
      const pace = (Math.abs(swing - was) * stepsPerSecond) / elapsed;
      if (pace > slowestSwing) {
        const share = Math.min(1, pace / fastestSwing);
        speaker.keep(pipeGrinds, {
          pan,
          volume: 0.3 + 0.7 * share,
          pitch: 0.75 + 0.5 * share,
        });
      }
      if (turn.count > past.count) {
        speaker.play(pipeLands, { pan: 0.6 * turn.side });
      }
      const isMore = loadOf(turn.count) > loadOf(turn.count - 1);
      const hasEnded = past.state === "GUSHING" && turn.state === "RETURNING";
      if (hasEnded && isMore) speaker.play(pressureRises);

      for (const [position, pawn] of pawns.entries()) {
        const struggle = readStruggle(pawn);
        const earlier = readStruggle(before.pawns[position] ?? pawn);
        const isOwn = position === own || own < 0;
        const place = panOf(pawn.x, halfWidth);
        const isRam = struggle.ramSteps > earlier.ramSteps;
        if (isRam && isNews(rammedAt, position, step)) {
          speaker.play(pipeRammed, {
            pan: place,
            volume: (0.45 + 0.55 * struggle.ramStrength) * (isOwn ? 1 : 0.7),
            pitch: 1.15 - 0.25 * struggle.ramStrength,
          });
        }
        const isWashed = struggle.washSteps > earlier.washSteps;
        if (isWashed && isNews(wetAt, position, step)) {
          speaker.play(splash, {
            pan: place,
            volume: isOwn ? 1 : 0.6,
            pitch: 1.1,
          });
        }
      }
    },
  };
}
