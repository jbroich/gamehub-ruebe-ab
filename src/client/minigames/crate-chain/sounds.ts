import type {
  Chains,
  GoodsKind,
} from "../../../shared/minigames/crate-chain.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { shove } from "../../sound/effects/moves.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import { fallSteps, findHands, listGoods, listLoad } from "./shown-chains.ts";

/** Something lands in two hands, more or less where it was meant to. */
const catches: SoundDesign = {
  name: "Kistenkette catch",
  seconds: 0.22,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.03, 0],
      ],
      into: studio.filter("bandpass", 1300, 0.7),
    });
    studio.strike(materials.wood, { pitch: 230, force: 0.9, ringing: 0.7 });
    studio.strike(materials.body, { pitch: 150, force: 0.7, ringing: 0.6 });
  },
};

/** Exactly right, and everybody shall know it. */
const catchesExactly: SoundDesign = {
  name: "Kistenkette exact catch",
  seconds: 0.4,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 300, force: 1, ringing: 0.7 });
    studio.strike(materials.glass, { pitch: 1320, force: 0.8, ringing: 1.1 });
    studio.strike(materials.glass, { at: 0.05, pitch: 1980, force: 0.6 });
  },
};

/** Two hands and nothing in between. */
const grabsAir: SoundDesign = {
  name: "Kistenkette miss",
  seconds: 0.14,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.06, 0],
      ],
      into: studio.filter("bandpass", 1900, 0.8),
    });
    studio.strike(materials.bone, { pitch: 720, force: 0.5 });
  },
};

const crateBreaks: SoundDesign = {
  name: "Kistenkette crate breaks",
  seconds: 0.55,
  level: "EVENT",
  build(studio) {
    for (let board = 0; board < 8; board++) {
      studio.strike(materials.wood, {
        at: board ** 1.3 * 0.022,
        pitch: studio.between(190, 460),
        force: 1 - board * 0.1,
      });
    }
  },
};

const melonBursts: SoundDesign = {
  name: "Kistenkette melon bursts",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 260],
        [0.09, 90],
      ],
      volume: [
        [0, 1],
        [0.18, 0],
      ],
      into: studio.dirt(4, studio.filter("lowpass", 1500)),
    });
    studio.noise({
      volume: [
        [0, 1.4],
        [0.05, 0.9],
        [0.32, 0],
      ],
      into: studio.flutter(33, 0.7, studio.filter("bandpass", 1500, 0.8)),
    });
  },
};

/** It hits the ground, and it is not as dead as everybody thought. */
const fishFlops: SoundDesign = {
  name: "Kistenkette fish flops",
  seconds: 0.95,
  level: "EVENT",
  build(studio) {
    for (const [at, force] of [
      [0, 1],
      [0.21, 0.7],
      [0.38, 0.6],
      [0.6, 0.4],
      [0.78, 0.25],
    ] as const) {
      studio.noise({
        at,
        volume: [
          [0, force],
          [0.045, 0],
        ],
        into: studio.filter("bandpass", 1050, 0.9),
      });
      studio.strike(materials.body, { at, pitch: 165, force, ringing: 0.5 });
    }
  },
};

/** One more on the truck. */
const loads: SoundDesign = {
  name: "Kistenkette on the truck",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 245, force: 0.8, ringing: 0.5 });
    studio.strike(materials.wood, { pitch: 170, force: 1 });
    studio.strike(materials.barrel, { pitch: 110, force: 0.6, ringing: 0.6 });
  },
};

/** The winners leave before anybody counts once more. */
const truckLeaves: SoundDesign = {
  name: "Kistenkette truck",
  seconds: 4.2,
  level: "EVENT",
  build(studio) {
    const engine = studio.fader(
      [
        [0, 0.5],
        [0.2, 1],
        [1.5, 1],
        [2.8, 0.45],
        [4.15, 0],
      ],
      studio.dirt(6, studio.filter("lowpass", 1400)),
    );
    // Two gears, and then it is around the corner.
    for (const [ratio, shape, volume] of [
      [1, "sawtooth", 1],
      [3.02, "square", 0.4],
    ] as const) {
      studio.tone({
        pitch: [
          [0, 21 * ratio],
          [0.35, 34 * ratio],
          [0.6, 30 * ratio],
          [1.7, 62 * ratio],
          [1.9, 44 * ratio],
          [3.2, 78 * ratio],
          [4.1, 88 * ratio],
        ],
        shape,
        volume: [
          [0, volume],
          [4.15, volume],
          [4.2, 0],
        ],
        into: engine,
      });
    }
    // The starter, before it catches.
    studio.noise({
      volume: [
        [0, 0.7],
        [0.22, 0],
      ],
      into: studio.flutter(17, 0.9, studio.filter("bandpass", 1200, 1)),
    });
  },
};

const breakSounds: Readonly<Record<GoodsKind, SoundDesign>> = {
  CRATE: crateBreaks,
  MELON: melonBursts,
  FISH: fishFlops,
};
/** The heavier it is, the deeper it lands in somebody's hands. */
const weightPitch: Readonly<Record<GoodsKind, number>> = {
  CRATE: 0.9,
  MELON: 1.05,
  FISH: 1.25,
};
/** News that come later than this belong to another moment, in steps. */
const longestDelay = 8;
/** In meters, from the middle to the edge of the picture. */
const halfWidth = 7;

export function createCrateChainSounds(chains: Chains): MinigameSounds {
  /**
   * What was already heard. A page hears late what the others did, so the past
   * may change, but nothing shall sound twice because of that.
   */
  const heard = new Set<string>();
  const loadCounts: [number, number] = [0, 0];

  function isNew(name: string): boolean {
    const isKnown = heard.has(name);
    heard.add(name);
    return !isKnown;
  }

  return {
    designs: [
      catches,
      catchesExactly,
      grabsAir,
      shove,
      ...Object.values(breakSounds),
      loads,
      truckLeaves,
    ],

    play(speaker, { now, before, own }) {
      const { phase, pawns, winners } = now;
      if (phase === "EXPLAINING") return;
      const ownTeam = own < 0 ? undefined : chains.findPlace(own).team;
      const volumeOf = (team: number) =>
        ownTeam === undefined || team === ownTeam ? 1 : 0.6;

      for (const [position, pawn] of pawns.entries()) {
        const { hands, step } = findHands(chains, position, own, now);
        const { holds, latest } = hands;
        const { team } = chains.findPlace(position);
        const place = {
          pan: panOf(pawn.x, halfWidth),
          volume: volumeOf(team) * (position === own || own < 0 ? 1 : 0.6),
        };
        // Whoever grabs a bit early only has it once it is there.
        if (holds && step >= holds.since && isNew(`${position} ${holds.id}`)) {
          const design = latest?.what === "PERFECT" ? catchesExactly : catches;
          if (step - holds.since <= longestDelay) {
            speaker.play(design, { ...place, pitch: weightPitch[holds.kind] });
          }
        }
        if (latest?.what !== "THROW" && latest?.what !== "MISS") continue;
        if (!isNew(`${position} ${latest.what} ${latest.step}`)) continue;
        if (step - latest.step > longestDelay) continue;
        if (latest.what === "MISS") speaker.play(grabsAir, place);
        else speaker.play(shove, { ...place, pitch: 1.15 });
      }

      for (const goods of listGoods(chains, now, own)) {
        const { isLost, age, team, id, kind, place } = goods;
        // The scene breaks it in the same moment.
        if (!isLost || age <= fallSteps || !isNew(`lost ${team} ${id}`)) {
          continue;
        }
        if (age - fallSteps > longestDelay) continue;
        const pan = panOf(place.x, halfWidth);
        speaker.play(breakSounds[kind], { pan, volume: volumeOf(team) });
      }

      const truckPan = panOf(chains.findX(chains.length), halfWidth);
      for (const team of [0, 1] as const) {
        const { length } = listLoad(chains, team, now);
        if (length <= loadCounts[team]) continue;
        loadCounts[team] = length;
        speaker.play(loads, {
          pan: truckPan,
          volume: volumeOf(team),
          // The fuller it is, the higher. Whoever hears that has to hurry.
          pitch: 0.85 + (0.4 * length) / chains.fullTruck,
        });
      }

      const isDecided =
        winners.length > 0 && winners.length < chains.figureCount;
      if (phase === "RANKING" && before.phase !== "RANKING" && isDecided) {
        speaker.play(truckLeaves, { pan: truckPan, delay: 0.4 });
      }
    },
  };
}
