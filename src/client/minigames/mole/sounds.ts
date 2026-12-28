import {
  findGateStep,
  mole as rules,
  readAccused,
  readSafe,
} from "../../../shared/minigames/mole.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { tick } from "../../sound/effects/house.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import type { MoleWatch } from "./mole-watch.ts";

/** All of them at once, more or less, because it is that heavy. */
const bootsLand: SoundDesign = {
  name: "Maulwurf steps",
  seconds: 0.4,
  level: "DETAIL",
  build(studio) {
    for (const [at, pitch, force] of [
      [0, 150, 1],
      [0.025, 185, 0.6],
      [0.06, 132, 0.8],
      [0.095, 170, 0.5],
    ] as const) {
      studio.strike(materials.wood, { at, pitch, force, ringing: 0.8 });
      studio.strike(materials.body, { at, pitch: pitch * 0.7, force });
    }
  },
};

/** The safe swings to one side, and the beam would rather stay straight. */
const beamCreaks: SoundDesign = {
  name: "Maulwurf beam",
  seconds: 1.6,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    for (const [at, seconds, pitch, volume] of [
      [0, 0.55, 165, 1],
      [0.7, 0.35, 215, 0.6],
      [1.15, 0.4, 145, 0.8],
      [1.6, 0.55, 165, 1],
    ] as const) {
      studio.tone({
        at,
        pitch: [
          [0, pitch],
          [seconds, pitch * 1.2],
        ],
        shape: "sawtooth",
        volume: [
          [0, 0],
          [seconds * 0.3, volume],
          [seconds, 0],
        ],
        into: studio.flutter(
          19,
          1,
          studio.filter("bandpass", 780, 1.3),
          "triangle",
        ),
      });
    }
  },
};

/** Below somebody, but nobody can tell below whom. */
const planksCreak: SoundDesign = {
  name: "Maulwurf planks creak",
  seconds: 0.32,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.tone({
      pitch: [
        [0, 250],
        [0.27, 430],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.4],
        [0.2, 1],
        [0.29, 0],
      ],
      into: studio.flutter(
        [
          [0, 22],
          [0.28, 58],
        ],
        1,
        studio.filter("bandpass", 1150, 1.1),
        "triangle",
      ),
    });
  },
};

/** The rotten ones fall down, and nobody was on them. */
const plankBreaksOff: SoundDesign = {
  name: "Maulwurf plank breaks off",
  seconds: 0.85,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 330, force: 0.9 });
    studio.strike(materials.wood, { at: 0.04, pitch: 420, force: 0.5 });
    // It takes a while until it is down there.
    studio.strike(materials.wood, { at: 0.5, pitch: 260, force: 0.35 });
    studio.strike(materials.wood, { at: 0.62, pitch: 300, force: 0.2 });
  },
};

/** One corner of the safe goes through the floor, and out again. */
const safeCrashes: SoundDesign = {
  name: "Maulwurf crash",
  seconds: 1,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.tone({
      pitch: [
        [0, 260],
        [0.07, 105],
        [0.6, 78],
      ],
      volume: [
        [0, 1],
        [0.12, 0.7],
        [0.7, 0],
      ],
      into: studio.dirt(7, studio.filter("lowpass", 1900)),
    });
    for (const [at, pitch] of [
      [0, 190],
      [0.03, 310],
      [0.08, 240],
      [0.15, 370],
    ] as const) {
      studio.strike(materials.wood, { at, pitch, force: 1 });
    }
    studio.strike(materials.iron, { pitch: 220, force: 0.8, ringing: 0.6 });
  },
};

/** Its hinges were not made for this. */
const doorSprings: SoundDesign = {
  name: "Maulwurf door of the safe",
  seconds: 0.85,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.iron, { pitch: 340, force: 1, ringing: 0.6 });
    studio.tone({
      at: 0.05,
      pitch: [
        [0, 410],
        [0.35, 620],
        [0.7, 520],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0],
        [0.1, 0.8],
        [0.72, 0],
      ],
      into: studio.flutter(
        [
          [0, 34],
          [0.7, 13],
        ],
        1,
        studio.filter("bandpass", 1300, 1.3),
        "triangle",
      ),
    });
  },
};

/** The floor, all of it. And then nothing at all, for a long time. */
const floorGives: SoundDesign = {
  name: "Maulwurf floor gives way",
  seconds: 0.75,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    for (let board = 0; board < 8; board++) {
      studio.strike(materials.wood, {
        at: board * 0.05,
        pitch: studio.between(170, 420),
        force: 1 - board * 0.09,
      });
    }
    studio.noise({
      volume: [
        [0, 1],
        [0.35, 0],
      ],
      into: studio.flutter(33, 0.8, studio.filter("bandpass", 1100, 0.7)),
    });
  },
};

/** Very far down. Everybody looks at the hole, and then at each other. */
const safeHitsBottom: SoundDesign = {
  name: "Maulwurf impact",
  seconds: 2,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.tone({
      pitch: [
        [0, 170],
        [0.12, 72],
        [1.5, 52],
      ],
      volume: [
        [0, 1],
        [0.2, 0.6],
        [1.5, 0],
      ],
      into: studio.dirt(8, studio.filter("lowpass", 1300)),
    });
    studio.strike(materials.barrel, { pitch: 95, force: 1 });
    // The tunnel says it once more.
    for (const [at, force] of [
      [0.32, 0.45],
      [0.64, 0.22],
    ] as const) {
      studio.strike(materials.barrel, { at, pitch: 88, force });
    }
    for (let stone = 0; stone < 6; stone++) {
      studio.strike(materials.bone, {
        at: 0.75 + stone * 0.13,
        pitch: studio.between(380, 700),
        force: 0.4 - stone * 0.05,
      });
    }
  },
};

/** It is there. Whoever carried it needs a new back. */
const safeIsPutDown: SoundDesign = {
  name: "Maulwurf safe is put down",
  seconds: 0.7,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 160, force: 1 });
    studio.strike(materials.iron, { pitch: 230, force: 0.8, ringing: 0.6 });
    studio.strike(materials.barrel, { pitch: 105, force: 0.7, ringing: 0.6 });
  },
};

/** An arm goes up, and at its end is a finger. It was you! */
const fingerPoints: SoundDesign = {
  name: "Maulwurf finger",
  seconds: 0.26,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.5],
        [0.04, 0.9],
        [0.1, 0],
      ],
      into: studio.filter("bandpass", 1900, 1),
    });
    studio.strike(materials.bone, { at: 0.03, pitch: 620, force: 1 });
    studio.strike(materials.wood, { at: 0.03, pitch: 310, force: 0.7 });
  },
};

/** Something with large hands comes out of the ground. */
const earthBreaks: SoundDesign = {
  name: "Maulwurf earth breaks open",
  seconds: 1.35,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.5],
        [0.3, 1.3],
        [1.05, 0],
      ],
      into: studio.flutter(
        [
          [0, 13],
          [1, 31],
        ],
        0.8,
        studio.filter("bandpass", 620, 0.6),
      ),
    });
    studio.tone({
      pitch: [
        [0, 82],
        [0.35, 190],
        [0.9, 120],
      ],
      volume: [
        [0, 0.3],
        [0.3, 1],
        [1, 0],
      ],
      into: studio.dirt(6, studio.filter("lowpass", 1500)),
    });
    for (let lump = 0; lump < 6; lump++) {
      studio.strike(materials.body, {
        at: 0.45 + lump * 0.12,
        pitch: studio.between(150, 240),
        force: 0.6 - lump * 0.07,
      });
    }
  },
};

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 6;
/** So many steps of the game for every step of the boots. */
const pace = stepsPerSecond / 2;
/** Slower than this, in meters per second, the safe only hangs there. */
const slowest = 0.06;
/** Until the safe has reached the ground below the ground, in seconds. */
const fallSeconds = 1.3;
/** The last seconds in which everybody may still change their mind. */
const lastSeconds = 3;

/**
 * Everybody may sit in the same room here. So all pages sound the same: nothing
 * depends on the own note, on the own cracks, or on who somebody is, and not even
 * the own figure is louder than the others. That is also why the feet of the scene
 * stay silent.
 */
export function createMoleSounds(watch: MoleWatch): MinigameSounds {
  /** What was already heard. Whoever opens the page later has missed it. */
  let knownGates: number | undefined;
  let wasOver: boolean | undefined;

  return {
    designs: [
      bootsLand,
      beamCreaks,
      planksCreak,
      plankBreaksOff,
      safeCrashes,
      doorSprings,
      floorGives,
      safeHitsBottom,
      safeIsPutDown,
      fingerPoints,
      tick,
      earthBreaks,
    ],
    // With an accordion, nobody would hear the planks, or how quiet it gets.
    music: "SILENCE",
    hasSteps: false,

    play(speaker, { now, before }) {
      const { step, pawns } = now;
      const stage = watch.findStage(now);
      const gates = watch.findGates(now);
      const verdict = watch.findVerdict(now);
      const heardGates = knownGates ?? gates.length;
      const hasMissedEnd = wasOver ?? verdict !== undefined;
      knownGates = gates.length;
      wasOver = verdict !== undefined;
      if (stage === "WAITING") return;
      const { x, speed } = readSafe(pawns);
      const pan = panOf(x, halfWidth);

      if (stage === "CARRYING") {
        const stride = Math.floor(step / pace);
        if (stride !== Math.floor(before.step / pace)) {
          speaker.play(bootsLand, { pitch: stride % 2 === 0 ? 1 : 0.9 });
        }
        const share = Math.min(1, Math.abs(speed) / rules.speed);
        if (Math.abs(speed) > slowest) {
          speaker.keep(beamCreaks, {
            pan,
            volume: 0.3 + 0.7 * share,
            pitch: 0.85 + 0.35 * share,
          });
        }
        // They always creak, and on both sides. The news of what happens next may
        // already be here, but nobody can hear it from that.
        for (let gate = 0; gate < rules.gateCount; gate++) {
          if (!hasPassed(findGateStep(gate), before.step, step)) continue;
          speaker.play(planksCreak);
        }
      }

      for (const [index, { rotten, isCrash }] of gates.entries()) {
        if (index < heardGates) continue;
        const side = { pan: 0.4 * rotten };
        const isGone = watch.countCrashes(now) >= rules.mostCrashes;
        if (!isCrash) speaker.play(plankBreaksOff, side);
        else if (isGone && index === gates.length - 1) {
          speaker.play(floorGives, side);
          speaker.play(safeHitsBottom, { delay: fallSeconds });
        } else {
          speaker.play(safeCrashes, side);
          speaker.play(doorSprings, { pan, delay: 0.18 });
        }
      }

      const { accusingAt } = watch.details;
      if (stage === "ACCUSING" && accusingAt !== undefined) {
        for (const [position, pawn] of pawns.entries()) {
          const last = before.pawns[position];
          const accused = readAccused(pawn);
          if (!last || accused < 0 || accused === readAccused(last)) continue;
          speaker.play(fingerPoints, { pan: panOf(pawn.x, halfWidth) });
        }
        const endsAt = accusingAt + rules.accusingSteps;
        for (let left = lastSeconds; left > 0; left--) {
          const at = endsAt - left * stepsPerSecond;
          if (!hasPassed(at, before.step, step)) continue;
          speaker.play(tick, { pitch: 1 + 0.14 * (lastSeconds - left) });
        }
      }

      if (!verdict || hasMissedEnd) return;
      const hasArrived = verdict.accused.length === 0;
      if (hasArrived) speaker.play(safeIsPutDown, { pan });
      for (const position of verdict.moles) {
        speaker.play(earthBreaks, {
          pan: panOf(pawns[position]?.x ?? 0, halfWidth),
          delay: hasArrived ? 0.35 : 0,
        });
      }
    },
  };
}
