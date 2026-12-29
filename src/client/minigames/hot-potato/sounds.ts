import {
  findGlow,
  type PotatoYard,
} from "../../../shared/minigames/hot-potato.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import { countBeats, findPotatoPlace } from "./flight.ts";

/** Wet wood, and more of it than anybody needed. */
const fireCrackles: SoundDesign = {
  name: "Heiße Knolle fire",
  seconds: 3,
  level: "BACKGROUND",
  isLoop: true,
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.5],
        [studio.seconds, 0.5],
      ],
      into: studio.flutter(7, 0.4, studio.filter("lowpass", 620, 0.6)),
    });
    for (let spark = 0; spark < 26; spark++) {
      studio.strike(materials.bone, {
        at: studio.between(0.02, 2.9),
        pitch: studio.between(900, 2600),
        force: studio.between(0.15, 0.6),
        ringing: 0.25,
      });
    }
  },
};

/** The fire clears its throat. */
const fireSpits: SoundDesign = {
  name: "Heiße Knolle spit",
  seconds: 0.9,
  level: "EVENT",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0],
        [0.03, 1],
        [0.25, 0.3],
        [0.8, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 300],
          [0.1, 1500],
          [0.8, 700],
        ],
        1.1,
      ),
    });
    studio.tone({
      pitch: [
        [0, 170],
        [0.08, 420],
        [0.7, 880],
      ],
      volume: [
        [0, 0.8],
        [0.12, 0.6],
        [0.7, 0],
      ],
      shape: "triangle",
    });
    studio.strike(materials.wood, { pitch: 180, force: 0.9 });
  },
};

/** Water in a potato has nowhere to go. One of these for every beat. */
const potatoHisses: SoundDesign = {
  name: "Heiße Knolle hiss",
  seconds: 0.17,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0],
        [0.012, 1],
        [0.05, 0.5],
        [0.16, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 2100],
          [0.16, 3600],
        ],
        1.4,
      ),
    });
    studio.tone({
      pitch: [
        [0, 620],
        [0.1, 760],
      ],
      volume: [
        [0, 0.55],
        [0.11, 0],
      ],
      shape: "triangle",
    });
  },
};

/** Two hands that did not want this. */
const potatoCaught: SoundDesign = {
  name: "Heiße Knolle caught",
  seconds: 0.4,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.body, { pitch: 210, force: 1 });
    studio.noise({
      volume: [
        [0, 0.9],
        [0.3, 0],
      ],
      into: studio.filter("highpass", 2400, 0.7),
    });
    studio.tone({
      pitch: [
        [0, 540],
        [0.07, 980],
        [0.3, 760],
      ],
      volume: [
        [0, 0.6],
        [0.12, 0.5],
        [0.34, 0],
      ],
      vibrato: { perSecond: 17, depth: 0.07 },
      shape: "triangle",
    });
  },
};

/** Lunch is ready, and it is everywhere. */
const potatoBursts: SoundDesign = {
  name: "Heiße Knolle burst",
  seconds: 1.5,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.09, 0.45],
        [0.5, 0],
      ],
      into: studio.dirt(4, studio.filter("lowpass", 1500, 0.8)),
    });
    studio.tone({
      pitch: [
        [0, 320],
        [0.12, 90],
        [0.4, 62],
      ],
      volume: [
        [0, 1],
        [0.4, 0],
      ],
      into: studio.dirt(3),
    });
    // And then all of it comes down again.
    for (let blob = 0; blob < 11; blob++) {
      const at = 0.3 + blob ** 1.25 * 0.055;
      studio.strike(materials.body, {
        at,
        pitch: studio.between(190, 420),
        force: 0.75 - blob * 0.05,
        ringing: 0.6,
      });
      studio.noise({
        at,
        volume: [
          [0, 0.35 - blob * 0.02],
          [0.05, 0],
        ],
        into: studio.filter("bandpass", studio.between(500, 1300), 2),
      });
    }
  },
};

/** News that come later than this belong to another moment, in steps. */
const longestDelay = 15;

export function createHotPotatoSounds(yard: PotatoYard): MinigameSounds {
  const { halfWidth } = yard.plan;
  return {
    designs: [
      fireCrackles,
      fireSpits,
      potatoHisses,
      potatoCaught,
      potatoBursts,
    ],

    play(speaker, { now, before, own }) {
      if (now.phase !== "PLAYING") return;
      const { seenStep, pawns } = now;
      const isNew = (step: number) =>
        hasPassed(step, before.seenStep, seenStep) &&
        seenStep - step < longestDelay;
      const panAt = (position: number) =>
        panOf(pawns[position]?.x ?? 0, halfWidth);
      speaker.keep(fireCrackles, { volume: 0.8 });
      for (const potato of yard.details.potatoes) {
        const { burst, passes, spitAt } = potato;
        if (isNew(spitAt)) speaker.play(fireSpits);
        for (const { step, to } of passes) {
          if (isNew(step)) {
            speaker.play(potatoCaught, {
              pan: panAt(to),
              volume: to === own || own < 0 ? 1 : 0.7,
            });
          }
        }
        if (burst && isNew(burst.step)) {
          speaker.play(potatoBursts, { pan: panAt(burst.position) });
        }
        const place = findPotatoPlace(potato, seenStep);
        if (place.kind === "GONE") continue;
        const beats = Math.floor(countBeats(potato, seenStep));
        const isBeat = beats > Math.floor(countBeats(potato, before.seenStep));
        if (!isBeat) continue;
        const holder = place.kind === "HELD" ? place.by : place.to;
        const glow = findGlow(potato, seenStep);
        speaker.play(potatoHisses, {
          pan: panAt(holder),
          volume: (holder === own ? 1 : 0.65) * (0.6 + 0.4 * glow),
          pitch: 0.8 + 0.75 * glow,
        });
      }
    },
  };
}
