import {
  countPlates,
  countPresses,
  findPressX,
  juicePress as rules,
  type JuicePressDetails,
  readPress,
} from "../../../shared/minigames/juice-press.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** Oil in thin pipes, and a pump that has had enough. */
const pumpRuns: SoundDesign = {
  name: "Saftpresse hydraulics",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    const housing = studio.flutter(15, 0.4, studio.filter("bandpass", 700, 1));
    for (const [pitch, volume] of [
      [146, 0.7],
      [293, 0.5],
      [587, 0.25],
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
    studio.noise({
      volume: [
        [0, 0.3],
        [studio.seconds, 0.3],
      ],
      into: studio.filter("bandpass", 3100, 1.1),
    });
  },
};

/** The jerk before it falls. Whoever hears this runs. */
const valveHisses: SoundDesign = {
  name: "Saftpresse warning",
  seconds: 0.42,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.iron, { pitch: 360, force: 1, ringing: 0.25 });
    studio.noise({
      volume: [
        [0, 0.9],
        [0.1, 1],
        [0.4, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 5200],
          [0.4, 2100],
        ],
        0.9,
      ),
    });
  },
};

/** Some tons of steel, and a floor that is used to it. */
const plateCrashes: SoundDesign = {
  name: "Saftpresse crash",
  seconds: 0.95,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.tone({
      pitch: [
        [0, 235],
        [0.08, 92],
        [0.6, 70],
      ],
      volume: [
        [0, 1],
        [0.1, 0.8],
        [0.7, 0],
      ],
      into: studio.dirt(7, studio.filter("lowpass", 1900)),
    });
    studio.strike(materials.sheet, { pitch: 230, force: 1, ringing: 0.9 });
    studio.strike(materials.iron, { at: 0.02, pitch: 310, force: 0.8 });
  },
};

/** One portion, with pulp. */
const juiceSplashes: SoundDesign = {
  name: "Saftpresse juice",
  seconds: 0.8,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.noise({
      volume: [
        [0, 1.5],
        [0.06, 1],
        [0.35, 0],
      ],
      into: studio.flutter(
        36,
        0.6,
        studio.filter(
          "bandpass",
          [
            [0, 900],
            [0.08, 2300],
            [0.35, 1000],
          ],
          0.7,
        ),
      ),
    });
    studio.tone({
      pitch: [
        [0, 290],
        [0.1, 110],
      ],
      volume: [
        [0, 0.8],
        [0.18, 0],
      ],
      into: studio.dirt(4, studio.filter("lowpass", 1600)),
    });
    for (let drop = 0; drop < 6; drop++) {
      const pitch = studio.between(500, 1100);
      studio.tone({
        at: 0.3 + drop * 0.075,
        pitch: [
          [0, pitch],
          [0.04, pitch * 1.7],
        ],
        volume: [
          [0, 0],
          [0.008, 0.5 - drop * 0.06],
          [0.05, 0],
        ],
      });
    }
  },
};

/** Back into shape, all at once. */
const popsUp: SoundDesign = {
  name: "Saftpresse pop",
  seconds: 0.24,
  level: "ACTION",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 210],
        [0.07, 880],
        [0.2, 620],
      ],
      volume: [
        [0, 0.4],
        [0.05, 1],
        [0.21, 0],
      ],
      into: studio.dirt(2),
    });
    studio.strike(materials.bone, { at: 0.06, pitch: 620, force: 0.7 });
  },
};

/** There are not many left. That is good for some, and bad for others. */
const alarmBeeps: SoundDesign = {
  name: "Saftpresse alarm",
  seconds: 0.75,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    const box = studio.dirt(3, studio.filter("bandpass", 1250, 0.9));
    for (const at of [0, 0.25, 0.5]) {
      studio.tone({
        at,
        pitch: 698,
        shape: "square",
        volume: [
          [0, 0.5],
          [0.02, 1],
          [0.13, 0.9],
          [0.17, 0],
        ],
        into: box,
      });
    }
  },
};

/** From this many plates on, everybody counts along. */
const lastPlates = 3;
/** News that come later than this belong to another moment, in steps. */
const longestDelay = stepsPerSecond;
/** Slower than this, in meters per second, nobody sees a plate move. */
const slowest = 0.3;

/** A plate is heard when it is seen, which is later for whoever is below it. */
export function createJuicePressSounds(
  readDetails: () => JuicePressDetails,
): MinigameSounds {
  /** By position, the last time somebody was heard becoming juice. */
  const squashedAt = new Map<number, number>();

  const countLeft = (pawns: readonly Pawn[]): number =>
    pawns
      .slice(0, countPresses(pawns.length))
      .map((pawn) => countPlates(pawns.length) - readPress(pawn).plate)
      .reduce((sum, left) => sum + Math.max(0, left), 0);

  return {
    designs: [
      pumpRuns,
      valveHisses,
      plateCrashes,
      juiceSplashes,
      popsUp,
      alarmBeeps,
    ],

    play(speaker, { now, before, own }) {
      const { phase, pawns, seenStep } = now;
      if (phase !== "PLAYING" && phase !== "RANKING") return;
      const { length: figureCount } = pawns;
      const pressCount = countPresses(figureCount);
      const halfWidth = pressCount > 1 ? 9 : 7;
      for (const [press, pawn] of pawns.slice(0, pressCount).entries()) {
        const last = before.pawns[press];
        if (!last || phase !== "PLAYING") continue;
        const [state, was] = [readPress(pawn), readPress(last)];
        const pan = panOf(findPressX(press, figureCount) + state.x, halfWidth);
        const speed = Math.hypot(state.velocityX, state.velocityZ);
        const isRising = state.phase === "RISING";
        if (isRising || speed > slowest) {
          const share = Math.min(1, speed / rules.speed);
          speaker.keep(pumpRuns, {
            pan,
            volume: isRising ? 1 : 0.35 + 0.65 * share,
            pitch: isRising ? 1.2 : 0.8 + 0.25 * share,
            voice: press,
          });
        }
        if (state.phase === was.phase) continue;
        if (state.phase === "FALLING") speaker.play(valveHisses, { pan });
        if (state.phase === "DOWN") speaker.play(plateCrashes, { pan });
      }

      for (const [position, step] of readDetails().squashedAt.entries()) {
        const pawn = pawns[position];
        if (step === null || !pawn || seenStep < step) continue;
        const place = {
          pan: panOf(pawn.x, halfWidth),
          volume: position === own || own < 0 ? 1 : 0.75,
        };
        if (squashedAt.get(position) !== step) {
          squashedAt.set(position, step);
          if (seenStep - step < longestDelay) {
            speaker.play(juiceSplashes, { ...place, delay: 0.04 });
          }
        }
        const isUpAt = step + rules.flatSteps;
        if (hasPassed(isUpAt, before.seenStep, seenStep)) {
          speaker.play(popsUp, place);
        }
      }

      const left = countLeft(pawns);
      if (left > lastPlates || left === 0 || left >= countLeft(before.pawns)) {
        return;
      }
      speaker.play(alarmBeeps, { pitch: 1 + 0.12 * (lastPlates - left) });
    },
  };
}
