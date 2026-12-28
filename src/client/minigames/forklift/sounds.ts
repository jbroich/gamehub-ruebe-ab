import {
  type CrateYard,
  findRole,
} from "../../../shared/minigames/forklift.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { speedsOf } from "../../../shared/vehicle.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { crateLands } from "../../sound/effects/goods.ts";
import { materials } from "../../sound/materials.ts";
import {
  type MinigameSounds,
  trackMusic,
} from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** An old diesel. It would rather stay in bed. */
const motor: SoundDesign = {
  name: "Staplerfahrer motor",
  seconds: 1,
  level: "BACKGROUND",
  isLoop: true,
  build(studio) {
    const steady = (volume: number) =>
      [
        [0, volume],
        [studio.seconds, volume],
      ] as const;
    const rattle = studio.flutter(16, 0.7, studio.output, "sawtooth");
    for (const [pitch, volume] of [
      [96, 0.6],
      [192, 0.45],
      [288, 0.3],
    ] as const) {
      studio.tone({
        pitch,
        shape: "sawtooth",
        volume: steady(volume),
        into: studio.dirt(4, studio.filter("lowpass", 1100, 0.8, rattle)),
      });
    }
    studio.noise({
      volume: steady(0.35),
      into: studio.filter("bandpass", 1900, 0.8, rattle),
    });
  },
};

/** The fork moves, and the chain has never seen any oil. */
const forkMoves: SoundDesign = {
  name: "Staplerfahrer fork",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    studio.tone({
      pitch: 410,
      shape: "triangle",
      volume: [
        [0, 0.5],
        [studio.seconds, 0.5],
      ],
      into: studio.flutter(24, 0.5),
    });
    for (let link = 0; link < studio.seconds * 12; link++) {
      studio.strike(materials.iron, {
        at: link / 12,
        pitch: link % 2 === 0 ? 910 : 1040,
        force: 0.3,
        ringing: 0.2,
      });
    }
  },
};

/** Careful, somebody drives without looking. */
const reverses: SoundDesign = {
  name: "Staplerfahrer reverse",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    for (const at of [0, 0.5]) {
      studio.tone({
        at,
        pitch: 1180,
        shape: "square",
        volume: [
          [0, 0.02],
          [0.01, 0.6],
          [0.2, 0.6],
          [0.22, 0],
        ],
        into: studio.filter("bandpass", 1300, 1.2),
      });
    }
  },
};

const crateLifted: SoundDesign = {
  name: "Staplerfahrer crate lifted",
  seconds: 0.36,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.iron, { pitch: 430, force: 0.8, ringing: 0.5 });
    studio.strike(materials.wood, { at: 0.03, pitch: 260, force: 1 });
    studio.strike(materials.wood, { at: 0.12, pitch: 330, force: 0.5 });
  },
};

/** One more on the list, with a pencil that is much too short. */
const crateCounts: SoundDesign = {
  name: "Staplerfahrer crate counts",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.coin, { pitch: 1320, force: 0.9 });
    studio.strike(materials.coin, { at: 0.09, pitch: 1760, force: 1 });
  },
};

/** In meters per second. Slower than that, nobody calls it driving. */
const slowest = 0.5;
/** In meters per second, how much a height has to change to be heard. */
const slowestFork = 0.2;
const usualSpeed = 6.5;
/** In steps. After a longer one, nobody knows how fast the fork was. */
const longestStep = 6;

export function createForkliftSounds(yard: CrateYard): MinigameSounds {
  const { crews } = yard.details;
  return {
    designs: [motor, forkMoves, reverses, crateLifted, crateLands, crateCounts],
    music: trackMusic,
    // Only whoever is on foot walks.
    hasSteps: (position) => findRole(yard.details, position).role === "CARRIER",

    play(speaker, { now, before, own }) {
      if (now.phase !== "PLAYING") return;
      const [state, last] = [now, before].map(({ pawns }) =>
        yard.readState(pawns),
      );
      const ownTeam = own < 0 ? undefined : findRole(yard.details, own).team;
      const steps = now.step - before.step;
      crews.forEach(([driver = -1], team) => {
        const pawn = now.pawns[driver];
        const [fork, lastFork] = [state?.forks[team], last?.forks[team]];
        if (!pawn || !fork || !lastFork) return;
        const isOwn = ownTeam === undefined || ownTeam === team;
        const place = {
          volume: isOwn ? 1 : 0.6,
          pan: panOf(pawn.x, yard.halfWidth),
        };
        const voice = { ...place, voice: team };
        const { ahead } = speedsOf(pawn);
        const pitch = 0.8 + (0.7 * Math.abs(ahead)) / usualSpeed;
        speaker.keep(motor, { ...voice, pitch });
        if (ahead < -slowest) speaker.keep(reverses, voice);
        const isKnown = steps > 0 && steps < longestStep;
        const rising = isKnown
          ? ((fork.height - lastFork.height) * stepsPerSecond) / steps
          : 0;
        if (Math.abs(rising) > slowestFork) {
          const forkPitch = rising > 0 ? 1.1 : 0.85;
          speaker.keep(forkMoves, { ...voice, pitch: forkPitch });
        }
        if (fork.load === lastFork.load) return;
        // Whoever sees it lying there again also hears it.
        speaker.play(fork.load === undefined ? crateLands : crateLifted, place);
      });
      crews.forEach(([, , carrier = -1], team) => {
        const pawn = now.pawns[carrier];
        const [load, lastLoad] = [state?.hands[team], last?.hands[team]];
        if (!pawn || load === lastLoad) return;
        const volume = own < 0 || carrier === own ? 0.9 : 0.5;
        const pan = panOf(pawn.x, yard.halfWidth);
        const design = load === undefined ? crateLands : crateLifted;
        speaker.play(design, { volume, pan, pitch: 1.15 });
      });

      const [counts, lastCounts] = [now, before].map(({ pawns }) =>
        yard.countCrates(pawns),
      );
      counts?.forEach((count, team) => {
        if (count <= (lastCounts?.[team] ?? count)) return;
        const isOurs = ownTeam === undefined || ownTeam === team;
        speaker.play(crateCounts, {
          volume: isOurs ? 1 : 0.5,
          pitch: isOurs ? 1 : 0.7,
          pan: team === 0 ? -0.4 : 0.4,
        });
      });
    },
  };
}
