import {
  findSchedule,
  isAcross,
} from "../../../shared/minigames/short-circuit.ts";
import { hasFallen, stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { tick } from "../../sound/effects/house.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import type { Studio } from "../../sound/studio.ts";
import type { Floor } from "./floor.ts";

/** Current sounds the same everywhere: 100 times per second, and dirty. */
function buzz(
  studio: Studio,
  { seconds, volume, from = 0 }: BuzzOptions,
): void {
  const steady = [
    [0, 0.02],
    [0.012, volume],
    [seconds * 0.8, volume * 0.8],
    [seconds, 0],
  ] as const;
  const crackle = studio.filter("bandpass", 2600, 0.7);
  studio.tone({
    at: from,
    pitch: 100,
    shape: "sawtooth",
    volume: steady,
    into: studio.dirt(9, studio.filter("bandpass", 900, 0.5)),
  });
  studio.noise({
    at: from,
    volume: steady,
    into: studio.flutter(50, 1, studio.flutter(17, 0.7, crackle), "square"),
  });
}

interface BuzzOptions {
  readonly seconds: number;
  readonly volume: number;
  readonly from?: number;
}

/** Everything in the cellar hums, also when nothing happens. */
const cellarHums: SoundDesign = {
  name: "Kurzschluss cellar",
  seconds: 2,
  level: "BACKGROUND",
  isLoop: true,
  build(studio) {
    for (const [pitch, volume] of [
      [100, 0.5],
      [200, 0.8],
      [300, 0.5],
      [500, 0.22],
    ] as const) {
      studio.tone({
        pitch,
        volume: [
          [0, volume],
          [studio.seconds, volume],
        ],
        into: studio.flutter(1.5, 0.3),
      });
    }
  },
};

/** As long as the plates show that they are live. */
const platesGlow: SoundDesign = {
  name: "Kurzschluss live plates",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    const steady = (volume: number) =>
      [
        [0, volume],
        [studio.seconds, volume],
      ] as const;
    studio.tone({
      pitch: 100,
      shape: "sawtooth",
      volume: steady(0.6),
      into: studio.dirt(6, studio.filter("bandpass", 1400, 0.8)),
    });
    studio.noise({
      volume: steady(0.5),
      into: studio.flutter(25, 1, studio.filter("highpass", 3000), "square"),
    });
  },
};

const lightsOn: SoundDesign = {
  name: "Kurzschluss lights on",
  seconds: 0.4,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.iron, { pitch: 640, force: 0.9, ringing: 0.3 });
    studio.strike(materials.wood, { pitch: 300, force: 0.6 });
    buzz(studio, { seconds: 0.34, volume: 0.6, from: 0.01 });
  },
};

/** A heavy relay, and then nobody sees anything any more. */
const lightsOut: SoundDesign = {
  name: "Kurzschluss lights out",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 260, force: 0.8, ringing: 0.35 });
    studio.strike(materials.wood, { pitch: 170, force: 1 });
    studio.tone({
      pitch: [
        [0, 420],
        [0.38, 60],
      ],
      shape: "triangle",
      volume: [
        [0, 0.5],
        [0.42, 0],
      ],
    });
  },
};

/** The barrier rattles up, tooth by tooth. */
const barrierOpens: SoundDesign = {
  name: "Kurzschluss barrier",
  seconds: 0.55,
  level: "EVENT",
  build(studio) {
    for (let tooth = 0; tooth < 8; tooth++) {
      studio.strike(materials.iron, {
        at: tooth * 0.032,
        pitch: 360 + tooth * 28,
        force: 0.5 + tooth * 0.04,
        ringing: 0.2,
      });
    }
    studio.strike(materials.sheet, { at: 0.27, pitch: 330, force: 0.8 });
  },
};

/** The time is up, and the whole floor is live. */
const surge: SoundDesign = {
  name: "Kurzschluss surge",
  seconds: 0.7,
  level: "SIGNAL",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 90, force: 1, ringing: 0.6 });
    buzz(studio, { seconds: 0.62, volume: 1 });
  },
};

/** Somebody conducts. */
const shocked: SoundDesign = {
  name: "Kurzschluss shock",
  seconds: 0.95,
  level: "EVENT",
  build(studio) {
    buzz(studio, { seconds: 0.2, volume: 1 });
    buzz(studio, { seconds: 0.13, volume: 0.9, from: 0.25 });
    buzz(studio, { seconds: 0.28, volume: 1, from: 0.42 });
    // A bit of smoke is left.
    studio.noise({
      at: 0.68,
      volume: [
        [0, 0.02],
        [0.03, 0.35],
        [0.25, 0],
      ],
      into: studio.filter("highpass", 3800),
    });
  },
};

const lastSeconds = [3, 2, 1] as const;

/**
 * Which plates are live is only to be heard as little as it is to be seen: all
 * of them hum together, from the middle, and only as long as they glow.
 */
export function createShortCircuitSounds(floor: Floor): MinigameSounds {
  return {
    designs: [
      cellarHums,
      platesGlow,
      lightsOn,
      lightsOut,
      barrierOpens,
      surge,
      shocked,
      tick,
    ],
    // Whoever has to remember something needs no accordion.
    music: "SILENCE",

    play(speaker, { now, before, own }) {
      speaker.keep(cellarHums);
      for (const [position, pawn] of now.pawns.entries()) {
        const last = before.pawns[position];
        if (!last || !hasFallen(pawn) || hasFallen(last)) continue;
        speaker.play(shocked, { pan: panOf(last.x, 7) });
      }
      if (now.phase !== "PLAYING" || floor.isOff) return;
      const { round } = floor;
      const { darkAt, opensAt } = findSchedule(round);
      const isSeen = (step: number) =>
        hasPassed(step, before.seenStep, now.seenStep);
      if (floor.litAt(now.seenStep).size > 0) speaker.keep(platesGlow);
      if (isSeen(round.startsAt)) speaker.play(lightsOn);
      if (isSeen(darkAt)) speaker.play(lightsOut);
      if (hasPassed(opensAt, before.step, now.step)) {
        speaker.play(barrierOpens);
      }
      if (isSeen(round.endsAt)) speaker.play(surge);

      const pawn = now.pawns[own];
      const isUnderway = pawn && !hasFallen(pawn) && !isAcross(pawn, round);
      if (!isUnderway) return;
      for (const seconds of lastSeconds) {
        const at = round.endsAt - seconds * stepsPerSecond;
        if (at > opensAt && hasPassed(at, before.step, now.step)) {
          speaker.play(tick, { pitch: 1.4 - 0.1 * seconds });
        }
      }
    },
  };
}
