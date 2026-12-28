import {
  type Barrel,
  axleOf,
  barrelHockey as rules,
  doubleStep,
  lastStep,
  readBarrels,
  type Rink,
} from "../../../shared/minigames/barrel-hockey.ts";
import { type Pawn, shoveCoolDown } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { blowHorn } from "../../sound/players.ts";
import { panOf } from "../../sound/speaker.ts";

/** From the ceiling onto the ice, and everybody feels it in their feet. */
const barrelDrops: SoundDesign = {
  name: "Fasshockey barrel comes down",
  seconds: 0.85,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 104, force: 1 });
    studio.strike(materials.barrel, { at: 0.17, pitch: 112, force: 0.5 });
    // The ice does not like it.
    for (const [at, pitch] of [
      [0.01, 2100],
      [0.05, 1500],
      [0.09, 2700],
    ] as const) {
      studio.strike(materials.glass, { at, pitch, force: 0.5, ringing: 0.25 });
    }
  },
};

/** Hollow and heavy. Runs as fast as the barrel. */
const barrelRolls: SoundDesign = {
  name: "Fasshockey barrel rolls",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [studio.seconds, 1],
      ],
      into: studio.flutter(8, 0.6, studio.filter("bandpass", 330, 1.1)),
    });
    // The bung hits the ice once in every turn.
    for (let turn = 0; turn < studio.seconds * 4; turn++) {
      studio.strike(materials.barrel, {
        at: turn / 4,
        pitch: 190 + (turn % 2) * 22,
        force: 0.45,
        ringing: 0.35,
      });
    }
  },
};

/** The wrong way around, it does not roll at all. */
const barrelSlides: SoundDesign = {
  name: "Fasshockey barrel slides",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [studio.seconds, 1],
      ],
      into: studio.flutter(27, 0.5, studio.filter("bandpass", 2700, 1.4)),
    });
  },
};

const barrelIsKicked: SoundDesign = {
  name: "Fasshockey kick",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 165, force: 1, ringing: 0.7 });
    studio.strike(materials.sheet, { pitch: 420, force: 0.5, ringing: 0.3 });
    studio.strike(materials.body, { pitch: 150, force: 0.6 });
  },
};

const barrelHitsWall: SoundDesign = {
  name: "Fasshockey boards",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 175, force: 1 });
    studio.strike(materials.wood, { at: 0.03, pitch: 245, force: 0.7 });
    studio.strike(materials.barrel, { pitch: 128, force: 0.8, ringing: 0.8 });
  },
};

const barrelHitsBody: SoundDesign = {
  name: "Fasshockey body check",
  seconds: 0.3,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.body, { pitch: 135, force: 1 });
    studio.strike(materials.barrel, { pitch: 150, force: 0.5, ringing: 0.3 });
  },
};

/** As flat as a pancake, with everything that was inside. */
const flattens: SoundDesign = {
  name: "Fasshockey flat",
  seconds: 0.75,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.body, { pitch: 120, force: 1 });
    studio.noise({
      volume: [
        [0, 1.2],
        [0.05, 0.8],
        [0.22, 0],
      ],
      into: studio.flutter(41, 0.7, studio.filter("bandpass", 1200, 0.8)),
    });
    // The air has to go somewhere.
    studio.tone({
      at: 0.12,
      pitch: [
        [0, 640],
        [0.55, 210],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0],
        [0.05, 0.6],
        [0.56, 0],
      ],
      into: studio.flutter(30, 0.7, studio.filter("bandpass", 1300, 1.2)),
    });
  },
};

/** The horn of a fishing boat, and the herring that comes with it. */
const goalHorn: SoundDesign = {
  name: "Fasshockey goal",
  seconds: 1.5,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    for (const [at, seconds] of [
      [0, 0.32],
      [0.42, 0.95],
    ] as const) {
      blowHorn(studio, { at, pitch: 196, seconds });
      blowHorn(studio, { at, pitch: 247, seconds, volume: 0.7 });
    }
    for (let herring = 0; herring < 4; herring++) {
      studio.strike(materials.body, {
        at: 0.35 + herring * 0.17,
        pitch: 190 + herring * 14,
        force: 0.6,
        ringing: 0.5,
      });
    }
  },
};

/** From now on, it matters. */
const countsDouble: SoundDesign = {
  name: "Fasshockey double goals",
  seconds: 1,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    for (const [at, pitch] of [
      [0, 740],
      [0.13, 740],
      [0.32, 988],
      [0.45, 988],
    ] as const) {
      studio.strike(materials.bell, { at, pitch, force: 0.8, ringing: 0.3 });
    }
  },
};

/** One long breath, until somebody scores. */
const overtimeHorn: SoundDesign = {
  name: "Fasshockey overtime",
  seconds: 1.35,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    blowHorn(studio, {
      pitch: [
        [0, 165],
        [0.5, 165],
        [0.9, 220],
      ],
      seconds: 1.2,
    });
  },
};

/** Compared to the picture, in meters from the middle. */
const halfWidth = 9;
/** With every change of its speed above this, somebody or something was hit. */
const hardHit = 2.6;
/** Slower than this, in meters per second, it just lies there. */
const slowest = 0.5;
/** So close to the boards, it was them. */
const wallMargin = 0.1;
/** Between two bodies and a wall, it rattles. In steps. */
const shortestRebound = 6;
/** Whoever is that long on the ground was flattened, and not just shoved. */
const shovedSteps = 12;

/**
 * Everything on the ice is shown at the same moment, so all of it can be heard
 * from the barrel itself.
 */
export function createBarrelHockeySounds(rink: Rink): MinigameSounds {
  let knownGoals: number | undefined;
  const hitAt = [-Infinity, -Infinity];

  function isAtBoards(barrel: Barrel): boolean {
    const { halfLength, radius } = rules.barrel;
    const axle = axleOf(barrel);
    const reachX = Math.abs(axle.x) * halfLength + radius + wallMargin;
    const reachZ = Math.abs(axle.z) * halfLength + radius + wallMargin;
    return (
      Math.abs(barrel.x) + reachX >= rink.halfWidth ||
      Math.abs(barrel.z) + reachZ >= rink.halfDepth
    );
  }

  /** What has just changed the speed of the barrel, and how much. */
  function findBlow(
    barrel: Barrel,
    last: Barrel,
    hasShoved: boolean,
  ): { design: SoundDesign; strength: number } | undefined {
    if (barrel.number !== last.number || barrel.y > 0.1) return undefined;
    const change = Math.hypot(
      barrel.velocityX - last.velocityX,
      barrel.velocityZ - last.velocityZ,
    );
    if (change < hardHit) return undefined;
    const strength = Math.min(1, change / rules.kickSpeed);
    if (hasShoved) return { design: barrelIsKicked, strength };
    const design = isAtBoards(barrel) ? barrelHitsWall : barrelHitsBody;
    return { design, strength };
  }

  return {
    designs: [
      barrelDrops,
      barrelRolls,
      barrelSlides,
      barrelIsKicked,
      barrelHitsWall,
      barrelHitsBody,
      flattens,
      goalHorn,
      countsDouble,
      overtimeHorn,
    ],

    play(speaker, { now, before, own }) {
      const { phase, step, pawns } = now;
      const { goals } = rink.details;
      const heardGoals = knownGoals ?? goals.length;
      knownGoals = goals.length;
      if (phase === "EXPLAINING" || phase === "COUNTDOWN") return;
      for (const { team, worth } of goals.slice(heardGoals)) {
        speaker.play(goalHorn, {
          pan: team === 0 ? 0.4 : -0.4,
          pitch: worth > 1 ? 1.12 : 1,
        });
      }

      for (const [position, pawn] of pawns.entries()) {
        const last = before.pawns[position];
        if (!last || last.staggerSteps > shovedSteps) continue;
        if (pawn.staggerSteps <= shovedSteps) continue;
        speaker.play(flattens, {
          pan: panOf(pawn.x, halfWidth),
          volume: position === own || own < 0 ? 1 : 0.7,
        });
      }
      if (phase !== "PLAYING") return;

      const barrels = readBarrels(pawns);
      const lastBarrels = readBarrels(before.pawns);
      barrels.forEach((barrel, index) => {
        const last = lastBarrels[index] ?? barrel;
        const pan = panOf(barrel.x, halfWidth);
        const hasLanded = last.y > 0.1 && barrel.y < 0.02;
        if (hasLanded && barrel.number === last.number) {
          speaker.play(barrelDrops, { pan });
        }
        const blow = findBlow(barrel, last, hasShoved(pawns, before.pawns));
        const isKick = blow?.design === barrelIsKicked;
        const sinceHit = step - (hitAt[index] ?? -Infinity);
        if (!blow || (!isKick && sinceHit < shortestRebound)) return;
        const { design, strength } = blow;
        hitAt[index] = step;
        speaker.play(design, {
          pan,
          volume: 0.15 + 0.85 * strength,
          pitch: 0.92 + 0.16 * strength,
        });
      });
      // If there are two, the faster one drowns out the other one.
      const [barrel] = barrels
        .filter(({ y }) => y < 0.1)
        .toSorted((one, other) => speedOf(other) - speedOf(one));
      if (barrel) {
        const pan = panOf(barrel.x, halfWidth);
        const axle = axleOf(barrel);
        const { velocityX, velocityZ } = barrel;
        const slide = Math.abs(velocityX * axle.x + velocityZ * axle.z);
        const roll = Math.abs(velocityX * axle.z - velocityZ * axle.x);
        for (const [design, speed] of [
          [barrelRolls, roll],
          [barrelSlides, slide],
        ] as const) {
          if (speed < slowest) continue;
          const share = Math.min(1, speed / rules.kickSpeed);
          speaker.keep(design, {
            pan,
            volume: 0.3 + 0.7 * share,
            pitch: 0.7 + 0.8 * share,
          });
        }
      }

      if (hasPassed(doubleStep, before.step, step)) speaker.play(countsDouble);
      const isDraw = rink.countGoals(0) === rink.countGoals(1);
      if (isDraw && hasPassed(lastStep, before.step, step)) {
        speaker.play(overtimeHorn);
      }
    },
  };
}

function speedOf({ velocityX, velocityZ }: Barrel): number {
  return Math.hypot(velocityX, velocityZ);
}

function hasShoved(pawns: readonly Pawn[], before: readonly Pawn[]): boolean {
  return pawns.some(({ shoveCoolDownSteps: steps }, position) => {
    const last = before[position]?.shoveCoolDownSteps ?? 0;
    return steps > last && steps > shoveCoolDown / 2;
  });
}
