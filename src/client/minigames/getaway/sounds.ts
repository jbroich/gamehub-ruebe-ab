import {
  type Ballast,
  findJob,
  getaway,
  type Road,
  wayOf,
} from "../../../shared/minigames/getaway.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { barrelLands, crateLands } from "../../sound/effects/goods.ts";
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

/** Something that stood on the road does not stand there anymore. */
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

/** Ballast meets a bumper. */
const ballastBreaks: SoundDesign = {
  name: "Fluchtwagen ballast breaks",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 175, force: 1 });
    for (let splinter = 0; splinter < 10; splinter++) {
      studio.strike(materials.wood, {
        at: 0.02 + splinter * 0.03,
        pitch: studio.between(340, 980),
        force: 0.8 - splinter * 0.06,
        ringing: 0.35,
      });
    }
  },
};

/** Street cleaning, for once in time. */
const broomSweeps: SoundDesign = {
  name: "Fluchtwagen broom",
  seconds: 0.45,
  level: "EVENT",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.1],
        [0.07, 1.4],
        [0.3, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 1600],
          [0.1, 4200],
          [0.3, 2200],
        ],
        0.9,
      ),
    });
    studio.strike(materials.wood, { at: 0.08, pitch: 420, force: 0.9 });
    studio.strike(materials.wood, { at: 0.2, pitch: 350, force: 0.5 });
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

/** So far away from the bridge its bell can be heard, in meters. */
const bridgeEarshot = 110;
const halfWidth = 8;
const usualSpeed = 13;
/** In seconds, so long ballast is in the air. */
const flight = 0.36;
/** In meters. Nobody hears the engine of a van further away than that. */
const engineEarshot = 26;

export function createGetawaySounds(road: Road): MinigameSounds {
  const { crews } = road.details;
  const vanOf = (pawns: readonly Pawn[], team: number) =>
    pawns[crews[team]?.[0] ?? -1];
  /** Whatever is in the first list, but not in the second one. */
  const findOnlyIn = (items: readonly Ballast[], others: readonly Ballast[]) =>
    items.filter(({ id }) => others.every((other) => other.id !== id));

  return {
    designs: [
      engine,
      tiresSqueal,
      crash,
      ballastBreaks,
      broomSweeps,
      bridgeRings,
      crateLands,
      barrelLands,
    ],
    music: trackMusic,
    // The vans do all the work.
    hasSteps: false,

    play(speaker, { now, before, own }) {
      if (now.phase !== "PLAYING") return;
      const ownTeam = own < 0 ? undefined : findJob(road.details, own).team;
      const ways = crews.map((_, team) => {
        const van = vanOf(now.pawns, team);
        return van ? wayOf(van) : 0;
      });
      const listener = ways[ownTeam ?? ways.indexOf(Math.max(...ways))] ?? 0;

      crews.forEach((_, team) => {
        const [van, last] = [now, before].map(({ pawns }) =>
          vanOf(pawns, team),
        );
        if (!van || !last) return;
        const distance = Math.abs(wayOf(van) - listener);
        const closeness = Math.max(0, 1 - distance / engineEarshot);
        const isOwn = ownTeam === undefined || team === ownTeam;
        const volume = isOwn ? 1 : 0.7 * closeness;
        const pan = panOf(van.x, halfWidth);
        const speed = Math.hypot(van.velocityX, van.velocityZ);
        const pitch = 0.55 + (0.6 * speed) / usualSpeed;
        speaker.keep(engine, { volume, pan, pitch, voice: team });
        if (van.staggerSteps > last.staggerSteps) {
          speaker.play(tiresSqueal, { volume, pan, delay: 0.05 });
        }
      });

      const standing = road.readBlocks(now.pawns);
      for (const block of road.readBlocks(before.pawns)) {
        if (standing.some(({ id }) => id === block.id)) continue;
        speaker.play(crash, { pan: panOf(block.x, halfWidth) });
      }

      const items = road.readBallast(now.pawns, now.step);
      const lastItems = road.readBallast(before.pawns, before.step);
      // What is new only has to be heard once it hits the ground.
      for (const { kind, x } of findOnlyIn(items, lastItems)) {
        const lands = kind === "CRATE" ? crateLands : barrelLands;
        const pan = panOf(x, halfWidth);
        speaker.play(lands, { pan, volume: 0.8, delay: flight });
      }
      const last = Math.min(...ways);
      for (const { x, z } of findOnlyIn(lastItems, items)) {
        // Whatever stayed far behind disappears without a sound.
        if (last - wayOf({ z }) > getaway.ballast.forgotten - 4) continue;
        const wasSwept = crews.some((_, team) => {
          const { sweepCoolDown } = road.readVan(now.pawns, team);
          return sweepCoolDown > road.readVan(before.pawns, team).sweepCoolDown;
        });
        const pan = panOf(x, halfWidth);
        speaker.play(wasSwept ? broomSweeps : ballastBreaks, { pan });
      }

      const left = getaway.length - Math.max(...ways);
      if (left < bridgeEarshot && left > 0) {
        speaker.keep(bridgeRings, { volume: 1.3 - left / bridgeEarshot });
      }
    },
  };
}
