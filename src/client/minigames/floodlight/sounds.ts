import {
  countGuards,
  findGlare,
  findSpots,
  floodlight as rules,
  type FloodlightDetails,
  readBeams,
} from "../../../shared/minigames/floodlight.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** A switch as large as a hand, somewhere on the wall. */
const lampSwitches: SoundDesign = {
  name: "Flutlicht switch",
  seconds: 0.32,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.iron, { pitch: 270, force: 1, ringing: 0.3 });
    studio.strike(materials.sheet, { pitch: 350, force: 0.6, ringing: 0.25 });
    studio.strike(materials.wood, { at: 0.05, pitch: 200, force: 0.8 });
  },
};

/** A motor below the lamp, and the lamp itself. */
const lampTurns: SoundDesign = {
  name: "Flutlicht lamp turns",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    const housing = studio.flutter(12, 0.3, studio.filter("bandpass", 620, 1));
    for (const [pitch, volume] of [
      [100, 0.9],
      [200, 0.6],
      [401, 0.35],
    ] as const) {
      studio.tone({
        pitch,
        shape: "sawtooth",
        volume: [
          [0, volume],
          [studio.seconds, volume],
        ],
        into: housing,
      });
    }
  },
};

/** Out of the light! Gets higher the less time is left. */
const lightBurns: SoundDesign = {
  name: "Flutlicht in the light",
  seconds: 0.6,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    for (const [pitch, volume] of [
      [440, 1],
      [660, 0.5],
    ] as const) {
      studio.tone({
        pitch,
        shape: "triangle",
        volume: [
          [0, volume],
          [studio.seconds, volume],
        ],
        into: studio.flutter(15, 0.85),
      });
    }
  },
};

/** Nothing but white, and small birds that nobody else can see. */
const blinds: SoundDesign = {
  name: "Flutlicht blinded",
  seconds: 1.05,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.glass, { pitch: 1500, force: 1, ringing: 0.3 });
    studio.strike(materials.iron, { pitch: 330, force: 1, ringing: 0.35 });
    studio.noise({
      volume: [
        [0, 1],
        [0.14, 0],
      ],
      into: studio.filter("bandpass", 2300, 0.6),
    });
    studio.tone({
      at: 0.1,
      pitch: [
        [0, 1050],
        [0.85, 420],
      ],
      shape: "triangle",
      volume: [
        [0, 0.2],
        [0.05, 0.8],
        [0.88, 0],
      ],
      vibrato: { perSecond: 8, depth: 0.09 },
    });
  },
};

/** A crate full of truffles, and nobody has seen anything. */
const picksCrate: SoundDesign = {
  name: "Flutlicht crate",
  seconds: 0.4,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 230, force: 0.9 });
    studio.strike(materials.wood, { at: 0.07, pitch: 330, force: 0.7 });
    for (const [at, pitch] of [
      [0.12, 190],
      [0.17, 230],
      [0.23, 205],
    ] as const) {
      studio.strike(materials.body, { at, pitch, force: 0.4, ringing: 0.4 });
    }
  },
};

/** One more on the cart, and it is not coming back. */
const crateIsSafe: SoundDesign = {
  name: "Flutlicht crate on the cart",
  seconds: 0.95,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.wood, { pitch: 180, force: 1 });
    studio.strike(materials.barrel, { pitch: 135, force: 0.6, ringing: 0.6 });
    for (const [at, pitch] of [
      [0.1, 659],
      [0.21, 988],
    ] as const) {
      studio.strike(materials.bell, { at, pitch, force: 0.8, ringing: 0.3 });
    }
  },
};

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 8;
/** Slower than this, in meters per second, a light stands still. */
const slowest = 0.4;
/** Whoever only runs through the edge of a light does not hear it. In steps. */
const leastGlare = 1.5;

/**
 * Everybody sees who stands in which light, and since when. So the page counts
 * along like the server does, with the lights that it shows.
 */
export function createFloodlightSounds(
  readDetails: () => FloodlightDetails,
): MinigameSounds {
  const glares = new Map<number, number>();
  let knownLoot = readDetails().thieves.map(({ hasLoot }) => hasLoot);

  return {
    designs: [
      lampSwitches,
      lampTurns,
      lightBurns,
      blinds,
      picksCrate,
      crateIsSafe,
    ],

    play(speaker, { now, before, own }) {
      const { phase, pawns, step, seenStep } = now;
      if (phase !== "PLAYING") return;
      const { thieves, news } = readDetails();
      const { length: figureCount } = pawns;
      const placeOf = (position: number) => ({
        pan: panOf(pawns[position]?.x ?? 0, halfWidth),
        volume: position === own || own < 0 ? 1 : 0.4,
      });

      const guardCount = countGuards(figureCount);
      for (const [guard, pawn] of pawns.slice(0, guardCount).entries()) {
        const last = before.pawns[guard];
        if (!last) continue;
        const { active, spots, velocityX, velocityZ } = readBeams(pawn);
        const pan = panOf(spots[active]?.x ?? 0, halfWidth);
        if (active !== readBeams(last).active) {
          speaker.play(lampSwitches, { pan });
        }
        const speed = Math.hypot(velocityX, velocityZ);
        if (speed < slowest) continue;
        const share = Math.min(1, speed / rules.light.speed);
        speaker.keep(lampTurns, {
          pan,
          volume: 0.4 + 0.6 * share,
          pitch: 0.8 + 0.3 * share,
          voice: guard,
        });
      }

      const spots = findSpots(pawns, figureCount);
      const passed = Math.max(0, step - before.step);
      const { dazedSteps, graceSteps, blindSteps, recovery } = rules;
      for (const [position, pawn] of pawns.entries()) {
        if (position < guardCount) continue;
        const { blindedAt = -Infinity } = thieves[position] ?? {};
        const isSpared =
          pawn.staggerSteps > 0 ||
          seenStep - blindedAt <= dazedSteps + graceSteps;
        const isLit = !isSpared && findGlare(pawn, spots) > 0;
        const known = isSpared ? 0 : (glares.get(position) ?? 0);
        const change = isLit ? passed : -recovery * passed;
        const glare = Math.max(0, known + change);
        glares.set(position, glare);
        if (!isLit || glare < leastGlare) continue;
        const share = Math.min(1, glare / blindSteps);
        const { pan, volume } = placeOf(position);
        speaker.keep(lightBurns, {
          pan,
          volume: volume * (0.4 + 0.6 * share),
          pitch: 0.7 + 1.1 * share,
          voice: position,
        });
      }

      const loot = thieves.map(({ hasLoot }) => hasLoot);
      for (const [position, hasLoot] of loot.entries()) {
        if (!hasLoot || knownLoot[position]) continue;
        speaker.play(picksCrate, placeOf(position));
      }
      knownLoot = loot;
      for (const { kind, position, step: at } of news) {
        if (!hasPassed(at, before.seenStep, seenStep)) continue;
        const { pan, volume } = placeOf(position);
        const design = kind === "BLINDED" ? blinds : crateIsSafe;
        speaker.play(design, { pan, volume: Math.max(0.65, volume) });
      }
    },
  };
}
