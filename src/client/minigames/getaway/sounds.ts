import {
  findJob,
  getaway,
  type Road,
} from "../../../shared/minigames/getaway.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { barrelLands } from "../../sound/effects/goods.ts";
import { materials } from "../../sound/materials.ts";
import {
  type MinigameSounds,
  trackMusic,
} from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** Four cylinders, and three of them work. */
const engine: SoundDesign = {
  name: "Fluchtwagen engine",
  seconds: 1,
  level: "BACKGROUND",
  isLoop: true,
  build(studio) {
    const steady = (volume: number) =>
      [
        [0, volume],
        [studio.seconds, volume],
      ] as const;
    const uneven = studio.flutter(27, 0.6, studio.output, "sawtooth");
    for (const [pitch, volume] of [
      [108, 0.7],
      [162, 0.4],
      [324, 0.3],
    ] as const) {
      studio.tone({
        pitch,
        shape: "sawtooth",
        volume: steady(volume),
        into: studio.dirt(5, studio.filter("lowpass", 1500, 0.9, uneven)),
      });
    }
    studio.noise({
      volume: steady(0.3),
      into: studio.filter("bandpass", 2400, 0.7),
    });
  },
};

/** Rubber that will be missed later. */
const tiresSqueal: SoundDesign = {
  name: "Fluchtwagen tires",
  seconds: 0.7,
  level: "ACTION",
  build(studio) {
    for (const [pitch, volume] of [
      [980, 0.6],
      [1310, 0.4],
    ] as const) {
      studio.tone({
        pitch: [
          [0, pitch],
          [0.15, pitch * 1.12],
          [0.6, pitch * 0.82],
        ],
        shape: "triangle",
        volume: [
          [0, 0.05],
          [0.04, volume],
          [0.4, volume * 0.7],
          [0.65, 0],
        ],
        vibrato: { perSecond: 33, depth: 0.03 },
        into: studio.dirt(3, studio.filter("bandpass", 1500, 0.8)),
      });
    }
  },
};

/** One car less, and a lot of paperwork. */
const crash: SoundDesign = {
  name: "Fluchtwagen crash",
  seconds: 0.9,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 210, force: 1, ringing: 0.6 });
    studio.strike(materials.barrel, { pitch: 96, force: 1, ringing: 0.6 });
    for (let piece = 0; piece < 9; piece++) {
      studio.strike(piece % 3 === 0 ? materials.glass : materials.wood, {
        at: 0.04 + piece * 0.055 + studio.between(0, 0.02),
        pitch: piece % 3 === 0 ? 1900 + piece * 90 : studio.between(260, 700),
        force: 0.75 - piece * 0.07,
        ringing: 0.5,
      });
    }
  },
};

/** A barrel against a truck. The truck is not impressed yet. */
const truckWobbles: SoundDesign = {
  name: "Fluchtwagen truck",
  seconds: 0.7,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 82, force: 1, ringing: 0.8 });
    studio.strike(materials.sheet, { pitch: 165, force: 0.9, ringing: 0.5 });
    studio.strike(materials.barrel, { at: 0.12, pitch: 118, force: 0.5 });
  },
};

/** The barrel rolls, and it does not roll straight. */
const barrelRolls: SoundDesign = {
  name: "Fluchtwagen barrel",
  seconds: 0.6,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    for (let turn = 0; turn < 6; turn++) {
      studio.strike(materials.barrel, {
        at: turn * 0.1,
        pitch: turn % 2 === 0 ? 190 : 214,
        force: turn % 3 === 0 ? 0.6 : 0.4,
        ringing: 0.3,
      });
    }
  },
};

/** A siren from the time before electricity, turned by hand. */
const siren: SoundDesign = {
  name: "Fluchtwagen siren",
  seconds: 1.2,
  level: "BACKGROUND",
  isLoop: true,
  build(studio) {
    studio.tone({
      pitch: [
        [0, 520],
        [0.6, 830],
        [1.2, 520],
      ],
      shape: "triangle",
      volume: [
        [0, 0.7],
        [1.2, 0.7],
      ],
      into: studio.dirt(2, studio.filter("bandpass", 1000, 0.8)),
    });
  },
};

/** The bridge goes up in a moment. */
const bridgeRings: SoundDesign = {
  name: "Fluchtwagen bridge",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    for (const [at, pitch] of [
      [0, 880],
      [0.5, 700],
    ] as const) {
      studio.strike(materials.crackedBell, { at, pitch, force: 0.9 });
    }
  },
};

/** In seconds. So long before the end, the bridge can be heard. */
const bridgeFrom = 8;
const halfWidth = 8;

export function createGetawaySounds(road: Road): MinigameSounds {
  const { crews } = road.details;

  return {
    designs: [
      engine,
      tiresSqueal,
      crash,
      truckWobbles,
      barrelRolls,
      siren,
      bridgeRings,
      barrelLands,
    ],
    music: trackMusic,
    // The vans do all the work.
    hasSteps: false,

    play(speaker, { now, before, own }) {
      if (now.phase !== "PLAYING") return;
      const { pawns, step } = now;
      const ownTeam = own < 0 ? undefined : findJob(road.details, own).team;
      crews.forEach((_, team) => {
        const van = road.vanOf(pawns, team);
        const last = road.vanOf(before.pawns, team);
        if (!van || !last) return;
        const isOwn = ownTeam === undefined || team === ownTeam;
        const place = {
          volume: isOwn ? 1 : 0.6,
          pan: panOf(van.x, halfWidth),
        };
        const pitch = 1 + Math.abs(van.velocityX) * 0.02;
        speaker.keep(engine, { ...place, pitch, voice: team });
        if (van.staggerSteps > last.staggerSteps) {
          speaker.play(tiresSqueal, place);
          speaker.play(crash, { ...place, volume: 0.6 * place.volume });
        }
      });

      const chasers = road.readChasers(pawns, step);
      const isAnybodyClose = chasers.some(({ z }) => z > 0 && z < 12);
      if (isAnybodyClose) {
        const isWild = chasers.some(({ isWarning, z }) => isWarning && z > 0);
        speaker.keep(siren, {
          pitch: isWild ? 1.5 : 1,
          volume: isWild ? 1.4 : 1,
        });
      }

      const oldHits = road.readHits(before.pawns);
      for (const { chaser, step: hitAt, position, place } of road.readHits(
        pawns,
      )) {
        const isOld = oldHits.some(
          (hit) => hit.step === hitAt && hit.position === position,
        );
        if (isOld) continue;
        const pan = panOf(place.x, halfWidth);
        speaker.play(road.isGone(pawns, chaser) ? crash : truckWobbles, {
          pan,
        });
      }

      const barrels = road.readBarrels(pawns, step);
      const oldBarrels = road.readBarrels(before.pawns, before.step);
      barrels.forEach(({ id, x }, voice) => {
        const pan = panOf(x, halfWidth);
        speaker.keep(barrelRolls, { pan, voice });
        if (oldBarrels.every((barrel) => barrel.id !== id)) {
          speaker.play(barrelLands, { pan, volume: 0.8, delay: 0.14 });
        }
      });

      const left = (getaway.duration - step) / stepsPerSecond;
      if (left < bridgeFrom && left > 0) {
        speaker.keep(bridgeRings, { volume: 1.3 - left / bridgeFrom });
      }
    },
  };
}
