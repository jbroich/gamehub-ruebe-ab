import {
  createGround,
  indexOfBody,
  undercover as rules,
  type UndercoverDetails,
} from "../../../shared/minigames/undercover.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import { rattleSteps, slapSteps } from "./show.ts";

/** Many small feet and a lot of mumbling. Nobody stands out from it. */
const crowdMumbles: SoundDesign = {
  name: "Untergetaucht crowd",
  seconds: 2,
  level: "BACKGROUND",
  isLoop: true,
  build(studio) {
    for (const [pitch, perSecond] of [
      [310, 3],
      [430, 4.5],
      [560, 2.5],
    ] as const) {
      studio.noise({
        volume: [
          [0, 0.6],
          [studio.seconds, 0.6],
        ],
        into: studio.flutter(
          perSecond,
          0.8,
          studio.filter("bandpass", pitch, 3),
          "triangle",
        ),
      });
    }
  },
};

const shuttersRattle: SoundDesign = {
  name: "Untergetaucht rattle",
  seconds: 0.5,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    for (let blow = 0; blow < 7; blow++) {
      studio.strike(materials.wood, {
        at: blow * 0.062,
        pitch: 340 + (blow % 2) * 120,
        force: 0.9,
      });
    }
    studio.strike(materials.sheet, { pitch: 620, force: 0.4, ringing: 0.3 });
  },
};

const shuttersOpen: SoundDesign = {
  name: "Untergetaucht open",
  seconds: 0.6,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 420],
        [0.12, 660],
        [0.32, 510],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.05],
        [0.08, 0.5],
        [0.34, 0],
      ],
      into: studio.flutter(28, 0.7, studio.filter("bandpass", 1300, 2)),
    });
    studio.strike(materials.wood, { at: 0.34, pitch: 210, force: 1 });
  },
};

const shuttersClose: SoundDesign = {
  name: "Untergetaucht close",
  seconds: 0.35,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 230, force: 1 });
    studio.strike(materials.wood, { at: 0.07, pitch: 300, force: 0.6 });
  },
};

/** A shell bursts, and somebody stands there who should not. */
const maskBursts: SoundDesign = {
  name: "Untergetaucht mask",
  seconds: 0.5,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.body, { pitch: 150, force: 1 });
    studio.strike(materials.bone, { at: 0.02, pitch: 640, force: 0.9 });
    studio.strike(materials.wood, { at: 0.05, pitch: 420, force: 0.8 });
    studio.noise({
      at: 0.03,
      volume: [
        [0, 1],
        [0.05, 0.5],
        [0.3, 0],
      ],
      into: studio.flutter(33, 0.8, studio.filter("bandpass", 2100, 1)),
    });
  },
};

/** Somebody ordinary has had enough. */
const potatoRages: SoundDesign = {
  name: "Untergetaucht rage",
  seconds: 0.55,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 190],
        [0.12, 330],
        [0.3, 280],
        [0.48, 400],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.1],
        [0.05, 0.9],
        [0.42, 0.6],
        [0.52, 0],
      ],
      into: studio.flutter(
        23,
        0.6,
        studio.dirt(3, studio.filter("bandpass", 900, 1.6)),
      ),
    });
  },
};

const slap: SoundDesign = {
  name: "Untergetaucht slap",
  seconds: 0.2,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1.4],
        [0.03, 0.4],
        [0.12, 0],
      ],
      into: studio.filter("bandpass", 1700, 0.9),
    });
    studio.strike(materials.body, { pitch: 230, force: 0.9 });
  },
};

const smokePuffs: SoundDesign = {
  name: "Untergetaucht smoke",
  seconds: 0.4,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.2],
        [0.05, 1],
        [0.35, 0],
      ],
      into: studio.filter(
        "lowpass",
        [
          [0, 2400],
          [0.3, 500],
        ],
        0.8,
      ),
    });
  },
};

/**
 * Only follows what every page has been told, never the secret: whoever sits in
 * the same room must not hear anything either.
 */
export function createUndercoverSounds(
  readDetails: () => UndercoverDetails,
): MinigameSounds {
  /** Nobody hides whose boots everybody knows. */
  const hasSteps = false;
  return {
    designs: [
      crowdMumbles,
      shuttersRattle,
      shuttersOpen,
      shuttersClose,
      maskBursts,
      potatoRages,
      slap,
      smokePuffs,
    ],
    hasSteps,

    play(speaker, { now, before }) {
      const { phase, seenStep, pawns } = now;
      if (phase !== "PLAYING") return;
      const { figureCount, looks, blows, unmasked } = readDetails();
      const { halfWidth } = createGround(figureCount);
      const isNew = (step: number) =>
        step > before.seenStep && step <= seenStep;
      const placeOf = (body: number) => ({
        pan: panOf(pawns[indexOfBody(body, figureCount)]?.x ?? 0, halfWidth),
      });
      const isQuiet = looks.some(
        ({ from, until }) => seenStep > from + rattleSteps && seenStep < until,
      );
      if (!isQuiet) speaker.keep(crowdMumbles);
      for (const { from, until } of looks) {
        if (isNew(from)) speaker.play(shuttersRattle);
        if (isNew(from + rattleSteps)) speaker.play(shuttersOpen);
        if (isNew(until)) speaker.play(shuttersClose);
      }
      for (const { step, body, victim } of blows) {
        if (isNew(step)) {
          const isFound = victim !== undefined;
          speaker.play(isFound ? maskBursts : potatoRages, placeOf(body));
        }
        if (victim !== undefined) {
          if (isNew(step + rules.unmasked - 5)) {
            speaker.play(smokePuffs, placeOf(body));
          }
          continue;
        }
        for (const at of slapSteps) {
          if (isNew(step + at)) speaker.play(slap, placeOf(body));
        }
      }
      if (isNew(rules.duration)) {
        for (const { body } of unmasked) {
          speaker.play(maskBursts, placeOf(body));
        }
      }
    },
  };
}
