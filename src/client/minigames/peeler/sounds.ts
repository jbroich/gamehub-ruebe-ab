import {
  findPeelerRound,
  findRoller,
  findWorth,
  peeler as rules,
  type PeelerDetails,
  stepsOutside,
} from "../../../shared/minigames/peeler.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { cashCaught } from "../../sound/effects/board.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import { findOwnImpact } from "./impact.ts";
import { worthPerLamp } from "./lamps.ts";

/** The roller turns, and it would like to do more than that. */
const rollerHums: SoundDesign = {
  name: "Schälmaschine roller",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    const housing = studio.filter("lowpass", 1100, 0.9);
    for (const [pitch, volume] of [
      [118, 0.5],
      [236, 0.35],
      [355, 0.2],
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
    const blades = studio.filter("bandpass", 2300, 1.2);
    studio.noise({
      volume: [
        [0, 0.5],
        [studio.seconds, 0.5],
      ],
      into: studio.flutter(20, 0.8, blades),
    });
  },
};

/** It stops and shakes. Nobody knows yet what for. */
const rollerRattles: SoundDesign = {
  name: "Schälmaschine rattle",
  seconds: 0.36,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    for (let blow = 0; blow < 6; blow++) {
      studio.strike(materials.sheet, {
        at: blow * 0.05,
        pitch: 470 + (blow % 2) * 130,
        force: 0.7,
        ringing: 0.15,
      });
    }
    studio.tone({
      pitch: 880,
      shape: "square",
      volume: [
        [0, 0.35],
        [0.12, 0.35],
        [0.14, 0],
        [0.18, 0.35],
        [0.3, 0.35],
        [0.34, 0],
      ],
      into: studio.filter("lowpass", 2400),
    });
  },
};

/**
 * Something rushes down. A feint and a blow begin alike, and this is over before
 * even the shortest feint is.
 */
const rollerRushes: SoundDesign = {
  name: "Schälmaschine whirr",
  seconds: 0.12,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.iron, { pitch: 700, force: 0.5, ringing: 0.12 });
    studio.noise({
      volume: [
        [0, 0.6],
        [0.02, 1],
        [0.095, 0],
      ],
      into: studio.flutter(90, 0.6, studio.filter("bandpass", 1900, 1.1)),
    });
  },
};

/** One lamp more, so there is a bit more at stake. */
const lampLights: SoundDesign = {
  name: "Schälmaschine lamp",
  seconds: 0.1,
  level: "DETAIL",
  build(studio) {
    studio.strike(materials.glass, { pitch: 1050, force: 0.6, ringing: 0.3 });
    studio.strike(materials.bone, { pitch: 1300, force: 0.5 });
  },
};

const handComesOut: SoundDesign = {
  name: "Schälmaschine hand",
  seconds: 0.26,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.4],
        [0.03, 1],
        [0.17, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 700],
          [0.16, 2600],
        ],
        1.2,
      ),
    });
    studio.strike(materials.sheet, { pitch: 520, force: 0.5, ringing: 0.25 });
  },
};

/** The roller is down. Whoever was quick enough only hears it. */
const rollerHits: SoundDesign = {
  name: "Schälmaschine blow",
  seconds: 0.55,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.sheet, { pitch: 230, force: 1, ringing: 0.6 });
    studio.strike(materials.barrel, { pitch: 96, force: 1, ringing: 0.5 });
    studio.strike(materials.wood, { pitch: 190, force: 1 });
  },
};

/** One long peel comes off, all the way around. */
const peelFlies: SoundDesign = {
  name: "Schälmaschine peel",
  seconds: 0.7,
  level: "EVENT",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.5],
        [0.08, 1],
        [0.5, 0],
      ],
      into: studio.flutter(
        [
          [0, 46],
          [0.5, 21],
        ],
        1,
        studio.filter("bandpass", 3000, 1.1),
        "triangle",
      ),
    });
    studio.tone({
      at: 0.38,
      pitch: [
        [0, 260],
        [0.1, 620],
      ],
      volume: [
        [0, 0],
        [0.03, 0.7],
        [0.14, 0],
      ],
    });
  },
};

/** Twice as much for whoever had the strongest nerves. */
const doubleBonus: SoundDesign = {
  name: "Schälmaschine double",
  seconds: 0.85,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    for (const [at, pitch] of [
      [0, 587],
      [0.12, 880],
    ] as const) {
      studio.strike(materials.bell, { at, pitch, force: 0.8, ringing: 0.35 });
    }
    for (let coin = 0; coin < 7; coin++) {
      studio.strike(materials.coin, {
        at: 0.2 + coin * 0.055,
        pitch: studio.between(2600, 4000),
        force: 0.55,
      });
    }
  },
};

/** News that come later than this belong to another moment, in steps. */
const longestDelay = 10;

/**
 * Everything about the roller comes from where it is to be seen. The page may
 * already know that a feint turns into nothing, but nobody hears it from here.
 */
export function createPeelerSounds(
  readDetails: () => PeelerDetails,
): MinigameSounds {
  let litCount = 0;
  /** In which steps the roller came down and hit, as far as it was heard. */
  let rushedAt = 0;
  let rattledAt = 0;
  let hitAt = 0;
  /** How many rounds were counted. */
  let countedRounds = 0;

  return {
    designs: [
      rollerHums,
      rollerRattles,
      rollerRushes,
      lampLights,
      handComesOut,
      rollerHits,
      peelFlies,
      cashCaught,
      doubleBonus,
    ],
    // Nobody shall miss how the machine sounds.
    music: "SILENCE",

    play(speaker, { now, before, own }) {
      const { phase, pawns, seenStep } = now;
      if (phase !== "PLAYING") return;
      const { rounds, moves, results } = readDetails();
      const round = findPeelerRound(rounds, seenStep);
      if (!round) return;
      const number = rounds.indexOf(round);
      const result = results[number];
      const halfWidth = (pawns.length * rules.distance) / 2 + 1;
      const placeOf = (position: number) => ({
        pan: panOf(pawns[position]?.x ?? 0, halfWidth),
        volume: position === own || own < 0 ? 1 : 0.45,
      });
      const isRecent = (step: number) => seenStep - step <= longestDelay;

      const impact = findOwnImpact(rounds, moves, seenStep);
      const way = findRoller(moves, seenStep - 1) - findRoller(moves, seenStep);
      const haste =
        impact === Infinity
          ? Math.min(1, Math.abs(way) / rules.strikeSpeed)
          : 0;
      speaker.keep(rollerHums, {
        pitch: 1 + 0.9 * haste,
        volume: 0.6 + 0.4 * haste,
      });
      const alarm = moves.findLast(
        ({ step, isAlarm }) => step <= seenStep && isAlarm,
      );
      if (alarm && alarm.step > rattledAt) {
        rattledAt = alarm.step;
        if (isRecent(alarm.step)) speaker.play(rollerRattles);
      }
      const rush = moves.findLast(
        ({ step, speed }) => step <= seenStep && speed === -rules.strikeSpeed,
      );
      if (rush && rush.step > rushedAt) {
        rushedAt = rush.step;
        if (isRecent(rush.step)) speaker.play(rollerRushes);
      }

      const until = Math.min(seenStep, impact, round.endsAt ?? Infinity);
      const count = Math.ceil(findWorth(round, until) / worthPerLamp);
      if (count > litCount) {
        speaker.play(lampLights, { pitch: 1 + 0.045 * Math.min(18, count) });
      }
      litCount = count;

      for (const [position, pawn] of pawns.entries()) {
        const last = before.pawns[position];
        if (!last || stepsOutside(last) > 0 || stepsOutside(pawn) === 0) {
          continue;
        }
        speaker.play(handComesOut, placeOf(position));
      }

      if (impact !== Infinity && impact > hitAt + 1) {
        hitAt = impact;
        if (isRecent(impact)) speaker.play(rollerHits);
        for (const [position, pawn] of pawns.entries()) {
          // Until the server has decided it, this is what everybody sees.
          const isPeeled =
            result?.peeled.includes(position) ?? stepsOutside(pawn) === 0;
          if (isPeeled && isRecent(impact)) {
            speaker.play(peelFlies, placeOf(position));
          }
        }
      }

      const { endsAt } = round;
      const isOver = endsAt !== undefined && seenStep >= endsAt;
      if (!isOver || !result || number < countedRounds) return;
      countedRounds = number + 1;
      if (!isRecent(endsAt)) return;
      for (const [position, gain] of result.gains.entries()) {
        if (gain > 0) speaker.play(cashCaught, placeOf(position));
      }
      for (const position of result.bravest) {
        speaker.play(doubleBonus, { ...placeOf(position), delay: 0.15 });
      }
    },
  };
}
