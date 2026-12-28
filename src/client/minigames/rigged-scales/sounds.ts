import {
  type Fault,
  findRound,
  findWeight,
  type GoodsKind,
  isFilling,
  readPointer,
  riggedScales as rules,
  type RiggedScalesDetails,
} from "../../../shared/minigames/rigged-scales.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** Somebody pulls at the rope, and the valve gives way. */
const valveOpens: SoundDesign = {
  name: "Falsche Waage rope",
  seconds: 0.3,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.4],
        [0.05, 0.8],
        [0.14, 0],
      ],
      into: studio.flutter(55, 0.8, studio.filter("bandpass", 1500, 1.2)),
    });
    studio.strike(materials.iron, { at: 0.08, pitch: 380, force: 0.8 });
  },
};

const valveShuts: SoundDesign = {
  name: "Falsche Waage valve shuts",
  seconds: 0.22,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.iron, { pitch: 300, force: 0.9, ringing: 0.25 });
    studio.strike(materials.wood, { pitch: 260, force: 0.8, ringing: 0.7 });
  },
};

const sandRuns: SoundDesign = {
  name: "Falsche Waage sand",
  seconds: 1,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    const chute = studio.filter("bandpass", 3200, 0.7);
    studio.noise({
      volume: [
        [0, 1],
        [studio.seconds, 1],
      ],
      into: studio.flutter(7, 0.25, chute),
    });
  },
};

/** One after the other, and none of them is happy about it. */
const fishRun: SoundDesign = {
  name: "Falsche Waage fish",
  seconds: 0.8,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    for (let fish = 0; fish < studio.seconds * 10; fish++) {
      const at = fish / 10;
      studio.noise({
        at,
        volume: [
          [0, 1],
          [0.035, 0],
        ],
        into: studio.filter("bandpass", 850 + (fish % 4) * 140, 1),
      });
      const pitch = 170 + (fish % 3) * 25;
      studio.strike(materials.body, { at, pitch, force: 0.8, ringing: 0.4 });
    }
  },
};

const screwsRun: SoundDesign = {
  name: "Falsche Waage screws",
  seconds: 1,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    for (let screw = 0; screw < studio.seconds * 32; screw++) {
      studio.strike(materials.coin, {
        at: screw / 32,
        pitch: studio.between(1700, 3600),
        force: studio.between(0.3, 0.8),
        ringing: 0.5,
      });
    }
  },
};

const stoneHangs: SoundDesign = {
  name: "Falsche Waage stone",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.body, { pitch: 118, force: 1 });
    studio.strike(materials.wood, { pitch: 200, force: 1 });
    studio.strike(materials.iron, { at: 0.03, pitch: 520, force: 0.5 });
  },
};

/** Rubber that is tied to something it does not like. */
const balloonPulls: SoundDesign = {
  name: "Falsche Waage balloon",
  seconds: 0.55,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 520],
        [0.14, 860],
        [0.22, 700],
        [0.42, 1180],
      ],
      shape: "triangle",
      volume: [
        [0, 0.2],
        [0.04, 0.8],
        [0.4, 0.6],
        [0.46, 0],
      ],
      into: studio.flutter(74, 0.7),
    });
  },
};

/** Somebody has parked their chewing gum in the pointer. */
const gumSticks: SoundDesign = {
  name: "Falsche Waage gum",
  seconds: 0.35,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 330],
        [0.12, 170],
        [0.26, 540],
      ],
      volume: [
        [0, 0.3],
        [0.03, 1],
        [0.2, 0.7],
        [0.3, 0],
      ],
      into: studio.dirt(3, studio.filter("lowpass", 1800)),
    });
  },
};

/** The pointer tears itself loose, and is stuck again right away. */
const pointerJumps: SoundDesign = {
  name: "Falsche Waage pointer jumps",
  seconds: 0.2,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.iron, { pitch: 760, force: 0.8, ringing: 0.25 });
    studio.strike(materials.bone, { pitch: 1050, force: 1, ringing: 1.5 });
  },
};

/** Too much of a good thing, and all of it lies on the floor. */
const scaleTips: SoundDesign = {
  name: "Falsche Waage tips over",
  seconds: 0.95,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.sheet, { pitch: 310, force: 1, ringing: 0.7 });
    studio.strike(materials.wood, { at: 0.04, pitch: 175, force: 1 });
    for (let piece = 0; piece < 12; piece++) {
      const isSmall = piece % 2 === 0;
      studio.strike(isSmall ? materials.coin : materials.sheet, {
        at: 0.1 + piece * 0.05 + studio.between(0, 0.02),
        pitch: isSmall ? studio.between(1900, 3200) : 600,
        force: 0.6 - piece * 0.035,
        ringing: 0.4,
      });
    }
  },
};

/** The bell on the counter, for whoever was closest. */
const counterBell: SoundDesign = {
  name: "Falsche Waage bell",
  seconds: 1.3,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    const bell = { pitch: 1175, ringing: 0.6 };
    studio.strike(materials.bell, { ...bell, force: 0.9 });
    studio.strike(materials.bell, { ...bell, at: 0.17, force: 0.6 });
  },
};

const runningSounds: Readonly<Record<GoodsKind, SoundDesign>> = {
  SAND: sandRuns,
  FISH: fishRun,
  SCREWS: screwsRun,
};
const faultSounds: Readonly<Partial<Record<Fault["kind"], SoundDesign>>> = {
  STONE: stoneHangs,
  BALLOON: balloonPulls,
  GUM: gumSticks,
};
/** The star comes up once every pointer has told the truth. */
const truthSteps = 18;
/** News that come later than this belong to another moment, in steps. */
const longestDelay = 20;

/**
 * Nobody hears what a scale really carries, only what the picture shows: that
 * something runs out, but not how much, and that the pointer jumps, but not how
 * wrong it is.
 */
export function createRiggedScalesSounds(
  readDetails: () => RiggedScalesDetails,
): MinigameSounds {
  /** When the latest round began, and how many bells have rung. */
  let begunAt: number | undefined;
  let toldRounds = 0;

  return {
    designs: [
      valveOpens,
      valveShuts,
      ...Object.values(runningSounds),
      stoneHangs,
      balloonPulls,
      gumSticks,
      pointerJumps,
      scaleTips,
      counterBell,
    ],

    play(speaker, { now, before, own }) {
      const { phase, pawns, step, seenStep } = now;
      if (phase !== "PLAYING") return;
      const { rounds, results } = readDetails();
      const latest = findRound(rounds, step);
      if (latest && latest.from !== begunAt) {
        begunAt = latest.from;
        const design = faultSounds[latest.fault.kind];
        if (design) speaker.play(design);
      }

      const halfWidth = (pawns.length * rules.distance) / 2 + 1;
      for (const [position, pawn] of pawns.entries()) {
        const last = before.pawns[position];
        // Everybody else is shown a bit later, so maybe still in another round.
        const clock = position === own ? "step" : "seenStep";
        const round = findRound(rounds, now[clock]);
        if (!last || !round) continue;
        const pan = panOf(pawn.x, halfWidth);
        const volume = position === own || own < 0 ? 1 : 0.3;
        const place = { pan, volume };
        const isRunning = isFilling(pawn);
        if (isRunning) {
          const design = runningSounds[round.goods];
          speaker.keep(design, { ...place, voice: position });
        }
        if (isRunning && !isFilling(last)) speaker.play(valveOpens, place);
        if (!isRunning && isFilling(last)) speaker.play(valveShuts, place);
        // What was on the scale before has nothing to do with this round.
        if (findRound(rounds, before[clock]) !== round) continue;
        const hasTipped = findWeight(pawn, round) === undefined;
        if (hasTipped && findWeight(last, round) !== undefined) {
          speaker.play(scaleTips, { pan, volume: Math.max(0.6, volume) });
        }
        const isStuck = round.fault.kind === "GUM" && !hasTipped;
        if (isStuck && readPointer(pawn, round) > readPointer(last, round)) {
          speaker.play(pointerJumps, place);
        }
      }

      const round = rounds[toldRounds];
      if (round?.endsAt === undefined) return;
      const late = seenStep - round.endsAt - truthSteps;
      if (late < 0) return;
      const winners = results[toldRounds]?.winners ?? [];
      toldRounds++;
      const [winner] = winners;
      if (winner === undefined || late > longestDelay) return;
      speaker.play(counterBell, {
        pan: panOf(pawns[winner]?.x ?? 0, halfWidth),
        // It rings for everybody, but a bit brighter for the own point.
        pitch: winners.includes(own) ? 1.12 : 1,
      });
    },
  };
}
