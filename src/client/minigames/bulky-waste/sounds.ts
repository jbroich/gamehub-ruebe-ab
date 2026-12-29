import {
  bulkyWaste as rules,
  findFlatSteps,
  isJunk,
  type JunkKind,
} from "../../../shared/minigames/bulky-waste.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { fridgeLands } from "../../sound/effects/goods.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import type { Courtyard } from "./bulky-waste.ts";

/** All of its strings at once, and none of them in tune with another one. */
const pianoLands: SoundDesign = {
  name: "Sperrmüll piano",
  seconds: 2.6,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.wood, { pitch: 120, force: 1 });
    studio.noise({
      volume: [
        [0, 1],
        [0.12, 0],
      ],
      into: studio.filter("bandpass", 900, 0.6),
    });
    [131, 185, 247, 262, 370, 415, 523, 740, 988].forEach((pitch, string) => {
      const seconds = 2.4 - string * 0.17;
      studio.tone({
        at: string * 0.012,
        pitch: [
          [0, pitch * 1.01],
          [0.05, pitch],
          [seconds, pitch * 0.995],
        ],
        shape: "triangle",
        volume: [
          [0, 0.5],
          [seconds * 0.3, 0.2],
          [seconds, 0],
        ],
      });
    });
    for (let key = 0; key < 9; key++) {
      studio.strike(materials.bone, {
        at: 0.12 + key ** 1.3 * 0.05,
        pitch: studio.between(900, 1700),
        force: 0.5 - key * 0.04,
      });
    }
  },
};

/** Cast iron and enamel. It rings for as long as nobody touches it. */
const tubLands: SoundDesign = {
  name: "Sperrmüll tub",
  seconds: 1.7,
  level: "SIGNAL",
  build(studio) {
    for (const [ratio, volume, seconds] of [
      [1, 1, 1.6],
      [1.52, 0.6, 1.2],
      [2.31, 0.5, 0.8],
      [3.6, 0.3, 0.5],
    ] as const) {
      studio.tone({
        pitch: 232 * ratio,
        volume: [
          [0, volume],
          [seconds * 0.3, volume * 0.35],
          [seconds, 0],
        ],
        into: studio.dirt(2),
      });
    }
    studio.strike(materials.iron, { pitch: 520, force: 1, ringing: 0.5 });
  },
};

/** Soft, and that is the worst thing about it. */
const diapersLand: SoundDesign = {
  name: "Sperrmüll diapers",
  seconds: 0.95,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 210, force: 0.8 });
    studio.noise({
      volume: [
        [0, 1.4],
        [0.1, 0.9],
        [0.45, 0],
      ],
      into: studio.flutter(
        17,
        0.7,
        studio.filter(
          "bandpass",
          [
            [0, 520],
            [0.45, 1250],
          ],
          1.1,
        ),
      ),
    });
    for (const at of [0.42, 0.6, 0.71]) {
      studio.tone({
        at,
        pitch: [
          [0, 430],
          [0.09, 240],
        ],
        volume: [
          [0, 0.05],
          [0.02, 0.5],
          [0.1, 0],
        ],
      });
    }
  },
};

/** Four generations have hidden things in there. */
const wardrobeLands: SoundDesign = {
  name: "Sperrmüll wardrobe",
  seconds: 2.4,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.wood, { pitch: 82, force: 0.55 });
    studio.strike(materials.wood, { pitch: 143, force: 0.55 });
    studio.noise({
      volume: [
        [0, 0.9],
        [0.25, 1],
        [0.7, 0.5],
        [1.3, 0],
      ],
      into: studio.dirt(3, studio.filter("lowpass", 1500, 0.7)),
    });
    for (let board = 0; board < 13; board++) {
      studio.strike(materials.wood, {
        at: 0.1 + board ** 1.25 * 0.06,
        pitch: studio.between(170, 420),
        force: 0.9 - board * 0.055,
      });
    }
    studio.strike(materials.glass, { at: 0.32, pitch: 1500, force: 0.8 });
    studio.strike(materials.bell, { at: 0.9, pitch: 640, force: 0.4 });
  },
};

/** Somebody has the window open, and no patience. */
const thrown: SoundDesign = {
  name: "Sperrmüll throw",
  seconds: 0.34,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.1],
        [0.12, 1],
        [0.3, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 500],
          [0.14, 1600],
          [0.3, 700],
        ],
        1.2,
      ),
    });
  },
};

/** Whatever is heavy whistles on its way down, and only that. */
const falls: SoundDesign = {
  name: "Sperrmüll fall",
  seconds: 0.95,
  level: "ACTION",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 1500],
        [0.9, 420],
      ],
      volume: [
        [0, 0.05],
        [0.3, 0.5],
        [0.84, 0.9],
        [0.92, 0],
      ],
      vibrato: {
        perSecond: 11,
        depth: [
          [0, 0.01],
          [0.9, 0.03],
        ],
      },
    });
  },
};

/** Right into the basket. */
const caught: SoundDesign = {
  name: "Sperrmüll caught",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 330, force: 0.6 });
    for (const [at, pitch] of [
      [0.02, 660],
      [0.1, 990],
    ] as const) {
      studio.strike(materials.bell, { at, pitch, force: 0.6, ringing: 0.3 });
    }
  },
};

/** Nobody wanted it. Now it is really rubbish. */
const shattered: SoundDesign = {
  name: "Sperrmüll shattered",
  seconds: 0.7,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 380, force: 0.6, ringing: 0.3 });
    for (let shard = 0; shard < 8; shard++) {
      studio.strike(materials.glass, {
        at: shard ** 1.3 * 0.035,
        pitch: studio.between(1300, 2600),
        force: 0.8 - shard * 0.08,
        ringing: 0.3,
      });
    }
  },
};

const landings: Readonly<Record<JunkKind, SoundDesign>> = {
  PIANO: pianoLands,
  FRIDGE: fridgeLands,
  TUB: tubLands,
  DIAPERS: diapersLand,
  WARDROBE: wardrobeLands,
};

const halfWidth = 8;
/** The whistle is over in the moment of the crash. */
const whistleSteps = 0.9 * stepsPerSecond;

export function createBulkyWasteSounds(yard: Courtyard): MinigameSounds {
  /** What was in every basket when somebody looked the last time. */
  const known = [...yard.details.points];
  return {
    designs: [...Object.values(landings), thrown, falls, caught, shattered],

    play(speaker, { now, before, own }) {
      if (now.phase !== "PLAYING") return;
      const passes = (at: number) => hasPassed(at, before.step, now.step);
      for (const drop of yard.details.drops) {
        const { kind, thrownAt, landsAt, taken, x } = drop;
        const pan = panOf(x, halfWidth);
        if (passes(thrownAt)) speaker.play(thrown, { pan });
        if (isJunk(kind)) {
          if (passes(landsAt - whistleSteps)) speaker.play(falls, { pan });
          if (passes(landsAt)) speaker.play(landings[kind], { pan });
        } else if (!taken && passes(landsAt + rules.graceSteps)) {
          speaker.play(shattered, { pan });
        }
      }
      now.pawns.forEach((pawn, position) => {
        const [last = 0, points = 0] = [
          known[position],
          yard.details.points[position],
        ];
        known[position] = points;
        if (points <= last || findFlatSteps(pawn) > 0) return;
        const volume = position === own || own < 0 ? 1 : 0.5;
        speaker.play(caught, { pan: panOf(pawn.x, halfWidth), volume });
      });
    },
  };
}
