import {
  guardDog as rules,
  type Yard,
} from "../../../shared/minigames/guard-dog.ts";
import {
  type Pawn,
  shoveCoolDown,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** Dentures by the kilo, and all of them shut at once. */
const jawsSnap: SoundDesign = {
  name: "Kettenhund jaws",
  seconds: 0.2,
  level: "ACTION",
  build(studio) {
    for (const [at, pitch, force] of [
      [0, 640, 1],
      [0.012, 910, 0.8],
      [0.03, 760, 0.5],
    ] as const) {
      studio.strike(materials.bone, { at, pitch, force, ringing: 1.3 });
      studio.strike(materials.wood, { at, pitch: pitch / 2, force: 0.5 });
    }
  },
};

/** This time, there was somebody in between, or at least their trousers. */
const biteLands: SoundDesign = {
  name: "Kettenhund bite",
  seconds: 0.55,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.bone, { pitch: 560, force: 1, ringing: 1.3 });
    studio.strike(materials.body, { pitch: 160, force: 1 });
    studio.noise({
      at: 0.05,
      volume: [
        [0, 0.6],
        [0.1, 1],
        [0.42, 0],
      ],
      into: studio.flutter(
        [
          [0, 38],
          [0.42, 72],
        ],
        0.9,
        studio.filter(
          "bandpass",
          [
            [0, 1300],
            [0.45, 2700],
          ],
          1,
        ),
        "triangle",
      ),
    });
  },
};

/** The chain is as long as it is. */
const chainYanks: SoundDesign = {
  name: "Kettenhund end of the chain",
  seconds: 0.6,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.iron, { pitch: 330, force: 1, ringing: 0.5 });
    studio.strike(materials.sheet, { pitch: 260, force: 0.6, ringing: 0.3 });
    studio.strike(materials.wood, { pitch: 150, force: 0.8 });
    for (let link = 0; link < 8; link++) {
      studio.strike(materials.iron, {
        at: 0.05 + link ** 1.2 * 0.035,
        pitch: studio.between(700, 1300),
        force: 0.6 - link * 0.06,
        ringing: 0.18,
      });
    }
  },
};

/** One link after the other over the stones of a yard. */
const chainRattles: SoundDesign = {
  name: "Kettenhund chain",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    for (let link = 0; link < studio.seconds * 24; link++) {
      studio.strike(materials.iron, {
        at: link / 24,
        pitch: 620 + ((link * 7) % 11) * 85,
        force: 0.35 + ((link * 5) % 7) * 0.08,
        ringing: 0.14,
      });
    }
    studio.noise({
      volume: [
        [0, 0.25],
        [studio.seconds, 0.25],
      ],
      into: studio.flutter(24, 0.7, studio.filter("bandpass", 2300, 1)),
    });
  },
};

/** Around a tree, which is not what the dog had in mind. */
const chainWraps: SoundDesign = {
  name: "Kettenhund chain around a tree",
  seconds: 0.35,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 240, force: 0.9 });
    for (const [at, pitch] of [
      [0.01, 540],
      [0.06, 690],
      [0.12, 610],
      [0.19, 760],
    ] as const) {
      studio.strike(materials.iron, { at, pitch, force: 0.6, ringing: 0.2 });
    }
  },
};

/** Two chains, and nobody will ever know which end belongs to whom. */
const chainsKnot: SoundDesign = {
  name: "Kettenhund knot",
  seconds: 0.95,
  level: "EVENT",
  build(studio) {
    for (let link = 0; link < 12; link++) {
      studio.strike(materials.iron, {
        at: link * 0.036,
        pitch: 420 + ((link * 5) % 7) * 120,
        force: 0.8,
        ringing: 0.2,
      });
    }
    // And tight.
    studio.tone({
      at: 0.4,
      pitch: [
        [0, 360],
        [0.28, 820],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0],
        [0.05, 0.6],
        [0.3, 0],
      ],
      into: studio.flutter(27, 0.9, studio.filter("bandpass", 1200, 1.4)),
    });
    studio.strike(materials.iron, {
      at: 0.69,
      pitch: 300,
      force: 0.9,
      ringing: 0.25,
    });
  },
};

/** The chain twangs, and somebody lies in the dirt. */
const chainTrips: SoundDesign = {
  name: "Kettenhund trip",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 210],
        [0.04, 290],
        [0.4, 240],
      ],
      shape: "triangle",
      volume: [
        [0, 0.8],
        [0.03, 1],
        [0.4, 0],
      ],
      into: studio.flutter(26, 0.6, studio.dirt(2)),
    });
    studio.strike(materials.iron, { pitch: 720, force: 0.5, ringing: 0.2 });
    studio.strike(materials.body, { at: 0.16, pitch: 130, force: 1 });
    studio.noise({
      at: 0.16,
      volume: [
        [0, 0.6],
        [0.18, 0],
      ],
      into: studio.filter("bandpass", 1000, 0.7),
    });
  },
};

/** It held on for as long as it could. */
const sausageComesOff: SoundDesign = {
  name: "Kettenhund sausage",
  seconds: 0.28,
  level: "ACTION",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 260],
        [0.05, 760],
        [0.12, 580],
      ],
      volume: [
        [0, 0.4],
        [0.03, 1],
        [0.15, 0],
      ],
    });
    studio.noise({
      at: 0.03,
      volume: [
        [0, 0.7],
        [0.03, 0],
      ],
      into: studio.filter("bandpass", 2100, 0.8),
    });
    // The other ones on the string swing against each other.
    studio.strike(materials.body, { at: 0.12, pitch: 210, force: 0.5 });
  },
};

/** Something fat lands in a tin barrow. Now it is safe. */
const barrowFills: SoundDesign = {
  name: "Kettenhund barrow",
  seconds: 0.4,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.body, { pitch: 190, force: 0.7 });
    studio.strike(materials.sheet, { pitch: 340, force: 0.6, ringing: 0.6 });
    studio.tone({
      pitch: [
        [0, 330],
        [0.06, 205],
        [0.3, 180],
      ],
      volume: [
        [0, 0.8],
        [0.08, 0.6],
        [0.34, 0],
      ],
      into: studio.dirt(4, studio.filter("lowpass", 1900)),
    });
  },
};

/** Whoever wears a dog has to do it properly. */
const barks: SoundDesign = {
  name: "Kettenhund bark",
  seconds: 0.24,
  level: "ACTION",
  build(studio) {
    const throat = studio.dirt(4);
    // The snout opens and shuts again.
    for (const [low, high, quality] of [
      [480, 900, 1.6],
      [1000, 1900, 2.2],
    ] as const) {
      studio.tone({
        pitch: [
          [0, 170],
          [0.05, 265],
          [0.2, 120],
        ],
        shape: "sawtooth",
        volume: [
          [0, 0.4],
          [0.03, 1],
          [0.1, 0.8],
          [0.2, 0],
        ],
        into: studio.filter(
          "bandpass",
          [
            [0, low],
            [0.06, high],
            [0.2, low],
          ],
          quality,
          throat,
        ),
      });
    }
    studio.noise({
      volume: [
        [0, 0.5],
        [0.08, 0.25],
        [0.2, 0],
      ],
      into: studio.filter("bandpass", 1200, 0.8),
    });
  },
};

/** The same dog, once it has found out where the chain ends. */
const yelps: SoundDesign = {
  name: "Kettenhund yelp",
  seconds: 0.34,
  level: "ACTION",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 560],
        [0.06, 1080],
        [0.3, 480],
      ],
      shape: "triangle",
      volume: [
        [0, 0.3],
        [0.04, 1],
        [0.31, 0],
      ],
      vibrato: { perSecond: 21, depth: 0.03 },
      into: studio.dirt(2, studio.filter("lowpass", 3200)),
    });
  },
};

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 8;
/** Until the teeth meet, in seconds after the dog has opened its mouth. */
const snapSeconds = 0.1;
/** Slower than this, in meters per second, a chain just lies there. */
const slowestDrag = 0.8;
/** In meters per second. Then a chain is as loud as it gets. */
const fastestDrag = 5;
/** A dog that runs right past a tree would rattle in every step. */
const shortestWrap = 0.5 * stepsPerSecond;
/** Now and then, for no reason at all. That is what dogs do. */
const barkSteps = 5 * stepsPerSecond;
/** There is a lot to bite, but nobody wants to hear about every single one. */
const quietSteps = 3 * stepsPerSecond;
/** Between the two halves of a proper bark, in seconds. */
const barkPause = 0.23;

/** When a dog barks for the first time after every so many steps. */
function findBark(round: number, dog: number): number {
  return round * barkSteps + ((round * 53 + dog * 71 + 40) % 100);
}

const hasKnot = ({ leash = [] }: Pawn): boolean =>
  leash.some(({ side }) => side === 0);

/** What everybody in the yard sees anyway, dogs and thieves alike. */
export function createGuardDogSounds(yard: Yard): MinigameSounds {
  /** How many sausages were in every barrow the last time. */
  let knownBarrows: readonly number[] | undefined;
  const wrappedAt: number[] = [];
  const barkedAt: number[] = [];
  let knottedAt = -Infinity;

  return {
    designs: [
      jawsSnap,
      biteLands,
      chainYanks,
      chainRattles,
      chainWraps,
      chainsKnot,
      chainTrips,
      sausageComesOff,
      barrowFills,
      barks,
      yelps,
    ],

    play(speaker, { now, before, own }) {
      const { phase, pawns, step } = now;
      const { barrows } = yard.details;
      const lastBarrows = knownBarrows ?? barrows;
      knownBarrows = barrows;
      if (phase === "EXPLAINING") return;
      const dogs = pawns.slice(0, yard.dogCount);
      const bark = (dog: number, delay: number, count: number) => {
        if (step - (barkedAt[dog] ?? -Infinity) < quietSteps) return;
        barkedAt[dog] = step;
        const pan = panOf(pawns[dog]?.x ?? 0, halfWidth);
        for (let index = 0; index < count; index++) {
          speaker.play(barks, {
            pan,
            delay: delay + index * barkPause,
            // The second dog is a bit smaller, and so is every second bark.
            pitch: (dog === 0 ? 0.95 : 1.2) * (1 + 0.06 * index),
            volume: 0.8,
          });
        }
      };

      for (const [position, pawn] of pawns.entries()) {
        const last = before.pawns[position];
        if (!last) continue;
        const place = {
          pan: panOf(pawn.x, halfWidth),
          volume: position === own || own < 0 ? 1 : 0.6,
        };
        const isHit = pawn.staggerSteps > last.staggerSteps + 1;
        if (!yard.isDog(position)) {
          if (isHit && pawn.staggerSteps > rules.tripSteps) {
            speaker.play(biteLands, place);
            bark(findClosest(pawn, dogs), 0.45, 2);
          } else if (isHit) speaker.play(chainTrips, place);
          const [loot, had] = [pawn.loot ?? 0, last.loot ?? 0];
          if (loot > had) {
            // Whatever lay around has already fallen off its string.
            const isFromTree = (last.pullSteps ?? 0) > 0;
            speaker.play(sausageComesOff, {
              ...place,
              pitch: (isFromTree ? 1 : 0.8) + 0.06 * loot,
            });
          }
          continue;
        }

        if (isHit) {
          speaker.play(chainYanks, place);
          speaker.play(yelps, { ...place, delay: 0.09 });
        }
        const hasSnapped =
          pawn.shoveCoolDownSteps > last.shoveCoolDownSteps &&
          pawn.shoveCoolDownSteps > shoveCoolDown / 2;
        if (hasSnapped)
          speaker.play(jawsSnap, { ...place, delay: snapSeconds });
        const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
        if (speed > slowestDrag) {
          speaker.keep(chainRattles, {
            pan: place.pan,
            volume: place.volume * Math.min(1, speed / fastestDrag),
            // Off the ground, it only jingles.
            pitch: yard.isTaut(position, pawn) ? 1.25 : 0.95,
            voice: position,
          });
        }
        const bends = pawn.leash?.length ?? 0;
        const isWrapped = bends > (last.leash?.length ?? 0) && !hasKnot(pawn);
        if (
          isWrapped &&
          step - (wrappedAt[position] ?? -Infinity) > shortestWrap
        ) {
          wrappedAt[position] = step;
          speaker.play(chainWraps, place);
        }
        const isKnotted = hasKnot(pawn) && !hasKnot(last);
        if (isKnotted && step - knottedAt > shortestWrap) {
          knottedAt = step;
          speaker.play(chainsKnot, { pan: place.pan });
        }
        const round = Math.floor(step / barkSteps);
        const isBarking =
          phase === "PLAYING" &&
          pawn.staggerSteps === 0 &&
          hasPassed(findBark(round, position), before.step, step);
        if (isBarking) bark(position, 0, 1 + (round % 2));
      }

      for (const [barrow, count] of barrows.entries()) {
        const added = count - (lastBarrows[barrow] ?? count);
        const pan = panOf(yard.plan.barrows[barrow]?.x ?? 0, halfWidth);
        for (let sausage = 0; sausage < added; sausage++) {
          speaker.play(barrowFills, {
            pan,
            delay: 0.09 * sausage,
            // The fuller, the higher. Dogs had better hurry then.
            pitch: 0.85 + (0.45 * yard.stolen) / yard.plan.goal,
          });
        }
      }
    },
  };
}

/** Which dog it was, as far as anybody can tell. */
function findClosest({ x, z }: Pawn, dogs: readonly Pawn[]): number {
  const distances = dogs.map((dog) => Math.hypot(dog.x - x, dog.z - z));
  return distances.indexOf(Math.min(...distances));
}
