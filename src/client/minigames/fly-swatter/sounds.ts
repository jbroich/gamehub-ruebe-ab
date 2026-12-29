import {
  findInsect,
  type InsectKind,
  insectKinds,
} from "../../../shared/minigames/cake-guests.ts";
import {
  type Cake,
  findStrikeEnd,
  flySwatter,
  readSwatter,
} from "../../../shared/minigames/fly-swatter.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** Wings are nothing but a tone that trembles. How high it is tells who it is. */
function createBuzz(
  name: string,
  pitch: number,
  tremble: { perSecond: number; depth: number },
  brightness: number,
): SoundDesign {
  return {
    name,
    seconds: 1,
    level: "DETAIL",
    isLoop: true,
    build(studio) {
      const into = studio.filter("bandpass", brightness, 0.8);
      for (const [detune, volume] of [
        [1, 0.6],
        [2, 0.3],
      ] as const) {
        studio.tone({
          pitch: pitch * detune,
          shape: "sawtooth",
          volume: [
            [0, volume],
            [studio.seconds, volume],
          ],
          vibrato: tremble,
          into,
        });
      }
    },
  };
}

const buzzes: Readonly<Record<InsectKind, SoundDesign>> = {
  FLY: createBuzz(
    "Fliegenklatsche fly",
    210,
    { perSecond: 9, depth: 0.05 },
    900,
  ),
  BLUEBOTTLE: createBuzz(
    "Fliegenklatsche bluebottle",
    98,
    { perSecond: 4, depth: 0.09 },
    420,
  ),
  WASP: createBuzz(
    "Fliegenklatsche wasp",
    430,
    { perSecond: 15, depth: 0.12 },
    2300,
  ),
};
/** They are many, and whoever is dangerous has to stand out. */
const loudness: Readonly<Record<InsectKind, number>> = {
  FLY: 0.35,
  BLUEBOTTLE: 0.8,
  WASP: 0.8,
};

const swish: SoundDesign = {
  name: "Fliegenklatsche swish",
  seconds: 0.2,
  level: "DETAIL",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.05],
        [0.11, 1],
        [0.19, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 900],
          [0.17, 2900],
        ],
        1.8,
      ),
    });
  },
};

/** Plastic on something that had plans for the evening. */
const smack: SoundDesign = {
  name: "Fliegenklatsche smack",
  seconds: 0.3,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.03, 0.25],
        [0.1, 0],
      ],
      into: studio.filter("bandpass", 1900, 0.7),
    });
    studio.strike(materials.body, { pitch: 240, force: 0.8 });
    studio.strike(materials.bone, { at: 0.02, pitch: 760, force: 0.5 });
  },
};

const fatSmack: SoundDesign = {
  name: "Fliegenklatsche fat smack",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.05, 0.4],
        [0.22, 0],
      ],
      into: studio.filter("bandpass", 1200, 0.6),
    });
    studio.strike(materials.body, { pitch: 190, force: 1, ringing: 1.3 });
    // It was full of something.
    studio.tone({
      at: 0.05,
      pitch: [
        [0, 700],
        [0.3, 180],
      ],
      shape: "triangle",
      volume: [
        [0, 0.05],
        [0.03, 0.6],
        [0.32, 0],
      ],
      into: studio.flutter(
        [
          [0, 30],
          [0.3, 12],
        ],
        0.6,
      ),
    });
  },
};

const intoCream: SoundDesign = {
  name: "Fliegenklatsche cream",
  seconds: 0.55,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.body, { pitch: 170, force: 0.7 });
    studio.noise({
      volume: [
        [0, 0.8],
        [0.08, 1],
        [0.42, 0],
      ],
      into: studio.filter(
        "lowpass",
        [
          [0, 2600],
          [0.4, 500],
        ],
        2,
      ),
    });
  },
};

/** The cream gives it back, but not without a fight. */
const pulledOut: SoundDesign = {
  name: "Fliegenklatsche plop",
  seconds: 0.26,
  level: "DETAIL",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 210],
        [0.09, 760],
      ],
      volume: [
        [0, 0.1],
        [0.06, 1],
        [0.12, 0],
      ],
    });
    studio.noise({
      at: 0.08,
      volume: [
        [0, 0.4],
        [0.12, 0],
      ],
      into: studio.filter("bandpass", 1300, 1),
    });
  },
};

const clack: SoundDesign = {
  name: "Fliegenklatsche clack",
  seconds: 0.35,
  level: "ACTION",
  build(studio) {
    for (const [at, pitch, force] of [
      [0, 980, 1],
      [0.03, 1240, 0.8],
      [0.11, 860, 0.4],
    ] as const) {
      studio.strike(materials.wood, { at, pitch, force });
      studio.strike(materials.bone, { at, pitch: pitch * 1.6, force });
    }
  },
};

/** Somebody blows up a hand. */
const swells: SoundDesign = {
  name: "Fliegenklatsche sting",
  seconds: 0.9,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 1900],
        [0.08, 1200],
      ],
      shape: "triangle",
      volume: [
        [0, 0.9],
        [0.1, 0],
      ],
    });
    studio.tone({
      at: 0.12,
      pitch: [
        [0, 240],
        [0.62, 820],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.05],
        [0.1, 0.6],
        [0.6, 0.5],
        [0.7, 0],
      ],
      vibrato: { perSecond: 19, depth: 0.06 },
      into: studio.filter("bandpass", 1100, 1.2),
    });
  },
};

/** And then all of the air wants out again. */
const deflates: SoundDesign = {
  name: "Fliegenklatsche deflates",
  seconds: 0.6,
  level: "ACTION",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 620],
        [0.25, 430],
        [0.5, 170],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.05],
        [0.04, 0.8],
        [0.5, 0],
      ],
      vibrato: { perSecond: 31, depth: 0.16 },
      into: studio.filter("bandpass", 900, 1),
    });
  },
};

export function createFlySwatterSounds(cake: Cake): MinigameSounds {
  const halfWidth = cake.halfWidth + 1.5;
  return {
    designs: [
      ...Object.values(buzzes),
      swish,
      smack,
      fatSmack,
      intoCream,
      pulledOut,
      clack,
      swells,
      deflates,
    ],
    // Nobody goes anywhere.
    hasSteps: false,
    findPan: ({ x }) => panOf(x, halfWidth),

    play(speaker, { now, before, own }) {
      const { insects, kills } = cake.details;
      for (const kind of insectKinds) {
        const flying = insects.flatMap((insect) => {
          const place =
            insect.kind === kind && findInsect(insect, now.seenStep);
          // A wasp never keeps its wings still.
          return place && (place.isFlying || kind === "WASP") ? [place] : [];
        });
        if (flying.length === 0) continue;
        const x = flying.reduce((sum, one) => sum + one.x, 0) / flying.length;
        const isInAir = flying.some(({ isFlying }) => isFlying);
        const crowd = Math.min(1.6, 0.7 + 0.3 * flying.length);
        const volume = loudness[kind] * crowd * (isInAir ? 1 : 0.4);
        speaker.keep(buzzes[kind], {
          volume,
          pan: panOf(Math.max(-halfWidth, Math.min(halfWidth, x)), halfWidth),
        });
      }
      for (const [position, pawn] of now.pawns.entries()) {
        const last = before.pawns[position];
        if (!last) continue;
        const isOwn = position === own;
        const place = {
          volume: isOwn ? 1 : 0.55,
          pan: panOf(pawn.x, halfWidth),
        };
        const [swatter, wasSwatter] = [readSwatter(pawn), readSwatter(last)];
        if (swatter.strike > 0 && wasSwatter.strike === 0) {
          speaker.play(swish, place);
        }
        if (wasSwatter.swollen > 8 && swatter.swollen <= 8) {
          speaker.play(deflates, place);
        }
        const pullsAt = findStrikeEnd("MISS") - 7;
        const isStuck = swatter.outcome === "MISS";
        const isOut = swatter.strike >= pullsAt && wasSwatter.strike < pullsAt;
        if (isStuck && isOut) speaker.play(pulledOut, place);
        const { outcome } = swatter;
        if (!outcome || wasSwatter.outcome === outcome) continue;
        if (outcome === "STUNG") speaker.play(swells, place);
        if (outcome === "BLOCKED") speaker.play(clack, place);
        if (outcome === "MISS") speaker.play(intoCream, place);
        if (outcome !== "HIT") continue;
        // The news about what it was may still be underway.
        const isFat = kills.some(
          (kill) =>
            kill.by === position &&
            kill.kind === "BLUEBOTTLE" &&
            Math.abs(kill.step - now.step) < flySwatter.strike.lies,
        );
        speaker.play(isFat ? fatSmack : smack, place);
      }
    },
  };
}
