import {
  judgePull,
  layerOf,
  placeOf,
  stackSizes,
} from "../../../shared/minigames/barrel-stack.ts";
import {
  type Course,
  handOf,
  isHopeless,
  type Pull,
  wobblyStack as rules,
} from "../../../shared/minigames/wobbly-stack.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { barrelLands } from "../../sound/effects/goods.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import type { Fall } from "../toppling.ts";
import { findTension } from "./stack-pose.ts";
import { findDownfall, findPull, secondsSince } from "./stack-view.ts";

/** The rope goes around another barrel. */
const picksBarrel: SoundDesign = {
  name: "Wackelstapel choice",
  seconds: 0.16,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 210, force: 0.5, ringing: 0.25 });
    studio.strike(materials.wood, { pitch: 380, force: 0.5, ringing: 0.6 });
  },
};

/** Steel on wood, and nobody dares to breathe. */
const pullsBarrel: SoundDesign = {
  name: "Wackelstapel pull",
  seconds: 0.36,
  level: "EVENT",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.4],
        [0.2, 1],
        [0.32, 0],
      ],
      into: studio.flutter(
        62,
        0.8,
        studio.filter(
          "bandpass",
          [
            [0, 700],
            [0.3, 1500],
          ],
          1,
        ),
      ),
    });
    studio.strike(materials.barrel, { at: 0.24, pitch: 145, force: 0.8 });
  },
};

/** Boards that carry more than they should. */
const woodCreaks: SoundDesign = {
  name: "Wackelstapel creak",
  seconds: 2.4,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    // Wood gives way in fits and starts.
    for (const [at, seconds, pitch, volume] of [
      [0, 0.5, 210, 0.9],
      [0.75, 0.32, 290, 0.6],
      [1.3, 0.62, 180, 1],
      [2.05, 0.22, 330, 0.5],
      [2.4, 0.5, 210, 0.9],
      [3.15, 0.32, 290, 0.6],
    ] as const) {
      studio.tone({
        at,
        pitch: [
          [0, pitch],
          [seconds, pitch * 1.25],
        ],
        shape: "sawtooth",
        volume: [
          [0, 0],
          [seconds * 0.3, volume],
          [seconds, 0],
        ],
        into: studio.flutter(
          23,
          1,
          studio.filter("bandpass", 1000, 1.4),
          "triangle",
        ),
      });
    }
  },
};

/** A board has to carry more than before, or hits the one below. */
const boardSnaps: SoundDesign = {
  name: "Wackelstapel board snaps",
  seconds: 0.4,
  level: "SIGNAL",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.04, 0],
      ],
      into: studio.filter("bandpass", 2400, 0.6),
    });
    for (const [at, pitch] of [
      [0, 260],
      [0.02, 390],
      [0.07, 210],
    ] as const) {
      studio.strike(materials.wood, { at, pitch, force: 1 });
    }
  },
};

/** The whole thing leans over, slowly at first. */
const stackTips: SoundDesign = {
  name: "Wackelstapel tips over",
  seconds: 0.75,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.tone({
      pitch: [
        [0, 330],
        [0.6, 120],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.4],
        [0.3, 0.9],
        [0.7, 0],
      ],
      into: studio.flutter(
        [
          [0, 15],
          [0.7, 48],
        ],
        1,
        studio.filter("bandpass", 1100, 1),
        "triangle",
      ),
    });
  },
};

const boardLands: SoundDesign = {
  name: "Wackelstapel board lands",
  seconds: 0.35,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 185, force: 1 });
    studio.strike(materials.wood, { at: 0.06, pitch: 240, force: 0.7 });
    studio.strike(materials.wood, { at: 0.12, pitch: 200, force: 0.35 });
  },
};

/** An egg finds the feet of whoever is to blame. */
const eggBreaks: SoundDesign = {
  name: "Wackelstapel egg",
  seconds: 0.26,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.bone, { pitch: 1700, force: 0.9 });
    studio.noise({
      at: 0.008,
      volume: [
        [0, 1],
        [0.07, 0],
      ],
      into: studio.filter("bandpass", 1300, 1),
    });
    studio.tone({
      at: 0.03,
      pitch: [
        [0, 340],
        [0.12, 150],
      ],
      volume: [
        [0, 0.1],
        [0.02, 0.8],
        [0.16, 0],
      ],
    });
  },
};

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 5;
/**
 * When some of the eggs arrive, in seconds after everything began to fall. The
 * scene throws a dozen of them, but nobody can tell so many apart.
 */
const eggsAt = [0.76, 0.84, 0.93, 1.02, 1.13] as const;
/** When new barrels hit their places, in steps. */
const arrivalLands = 24;
/** How long the boards creak after a pull, in steps. */
const creakSteps = 20;
/** Whoever opens the page later than that has missed the fall. */
const longestDelay = 0.4;

/** When something is on the floor, in seconds after it began to fall. */
function findLanding(fall: Fall): number | undefined {
  for (let seconds = 0; seconds < 2; seconds += 1 / stepsPerSecond) {
    if (fall.flightAt(seconds) <= 0) continue;
    if (fall.placeAt(seconds).y <= 0.3) return seconds;
  }
  return undefined;
}

/** In which step a barrel hits the floor that somebody has pulled out. */
function findDrop({ step, slot }: Pull): number {
  const { barrel, board } = stackSizes;
  const height = layerOf(slot) * (barrel.height + board.height);
  // It is thrown up a bit first, with the same numbers as in the scene.
  const seconds = (0.9 + Math.sqrt(0.81 + 34 * height)) / 17;
  return step + rules.pullSteps + seconds * stepsPerSecond;
}

export function createWobblyStackSounds(course: Course): MinigameSounds {
  /** Who has pulled in this turn, so that it is only heard once. */
  let pulledTurn: number | undefined;
  let hasFallen = false;

  return {
    designs: [
      picksBarrel,
      pullsBarrel,
      barrelLands,
      woodCreaks,
      boardSnaps,
      stackTips,
      boardLands,
      eggBreaks,
    ],

    play(speaker, { now, before, own }) {
      const { step, pawns, phase } = now;
      if (phase === "EXPLAINING") return;
      const situation = course.at(Math.floor(step));
      const { turn, barrels, collapse, pulled } = situation;
      const volume = turn === own || own < 0 ? 1 : 0.6;
      const pull = findPull(situation, pawns, step);

      const [hand, last] = [pawns[turn], before.pawns[turn]];
      if (situation.phase === "CHOOSING" && !pull && hand && last) {
        const { slot } = handOf(hand, turn);
        if (slot !== handOf(last, turn).slot) {
          const pitch = 0.9 + 0.09 * layerOf(slot);
          speaker.play(picksBarrel, { pitch, volume });
        }
      }
      // The own page shows a pull before the server has confirmed it, and it is
      // still the same one afterwards.
      if (pull && pull.by !== pulledTurn) {
        const pan = panOf(placeOf(pull.slot), halfWidth);
        speaker.play(pullsBarrel, { volume, pan });
        pulledTurn = pull.by;
      }
      const isNextTurn = situation.phase === "CHOOSING" && turn !== pulledTurn;
      // The same one may begin with the next stack.
      if (isNextTurn || situation.phase === "ARRIVING") pulledTurn = undefined;

      for (const one of course.pulls) {
        if (!hasPassed(findDrop(one), before.step, step)) continue;
        speaker.play(barrelLands, {
          pan: panOf(placeOf(one.slot), halfWidth),
        });
      }

      const isArriving = situation.phase === "ARRIVING";
      for (const slot of isArriving ? barrels.keys() : []) {
        // One after another, although they all come in at once.
        const arrivesAt = situation.since + arrivalLands + slot;
        const isDue = hasPassed(arrivesAt, before.step, step);
        if (!barrels[slot] || !isDue) continue;
        const pan = panOf(placeOf(slot), halfWidth);
        speaker.play(barrelLands, { pan, pitch: 1.25, volume: 0.6 });
      }

      // Everybody hears what everybody sees: it wobbles, or there is no hope.
      const age = pulled ? step - pulled.outAt : -1;
      const isWobbling = age >= 0 && age < creakSteps;
      const isDoomed = situation.phase === "CHOOSING" && isHopeless(situation);
      if (!collapse && (isWobbling || isDoomed)) {
        const worry = isDoomed ? 1 : findTension(barrels);
        speaker.keep(woodCreaks, {
          volume: 0.3 + 0.7 * worry,
          pitch: 0.85 + 0.4 * worry,
        });
      }
      if (!collapse && pulled && hasPassed(pulled.outAt, before.step, step)) {
        const { barrels: last } = course.at(pulled.outAt - 1);
        if (judgePull(last, pulled.slot) === "TIGHT") {
          const pan = panOf(placeOf(pulled.slot), halfWidth);
          speaker.play(boardSnaps, { pan, volume: 0.5, pitch: 1.2 });
        }
      }

      if (!collapse) hasFallen = false;
      const downfall = findDownfall(situation);
      if (!collapse || !downfall || hasFallen) return;
      hasFallen = true;
      const seconds = secondsSince(step, situation.since);
      if (seconds > longestDelay) return;
      speaker.play(collapse.isEmpty ? boardSnaps : stackTips);
      const drop = (design: SoundDesign, fall: Fall, index: number) => {
        const landing = findLanding(fall);
        if (landing === undefined) return;
        speaker.play(design, {
          delay: Math.max(0, landing - seconds),
          pan: panOf(fall.placeAt(landing).x, halfWidth),
          pitch: 0.88 + 0.07 * (index % 5),
          volume: 0.75,
        });
      };
      for (const [index, { fall }] of downfall.barrels.entries()) {
        drop(barrelLands, fall, index);
      }
      for (const [index, { fall }] of downfall.boards.entries()) {
        drop(boardLands, fall, index);
      }
      const pan = panOf(pawns[pulled?.by ?? 0]?.x ?? 0, halfWidth);
      for (const [index, landing] of eggsAt.entries()) {
        speaker.play(eggBreaks, {
          delay: Math.max(0, landing - seconds),
          pan,
          pitch: 0.9 + 0.08 * index,
        });
      }
    },
  };
}
