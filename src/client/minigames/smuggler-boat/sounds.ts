import {
  bowLength,
  type Canal,
  findBench,
  smugglerBoat,
} from "../../../shared/minigames/smuggler-boat.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { smallSplash } from "../../sound/effects/water.ts";
import { materials } from "../../sound/materials.ts";
import {
  type MinigameSounds,
  trackMusic,
} from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** One oar goes in, and the rowlock complains. */
const oarPulls: SoundDesign = {
  name: "Schmugglerboot oar",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 310, force: 0.7, ringing: 0.6 });
    studio.noise({
      at: 0.02,
      volume: [
        [0, 0.05],
        [0.06, 0.9],
        [0.42, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 700],
          [0.12, 1700],
          [0.42, 800],
        ],
        0.8,
      ),
    });
    studio.tone({
      at: 0.05,
      pitch: [
        [0, 330],
        [0.2, 270],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.02],
        [0.05, 0.16],
        [0.22, 0],
      ],
      into: studio.flutter(31, 0.9, studio.filter("bandpass", 900, 2)),
    });
  },
};

/** Both at the same time. That is how it should always sound. */
const bothPull: SoundDesign = {
  name: "Schmugglerboot both oars",
  seconds: 0.62,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 205, force: 1 });
    studio.strike(materials.body, { pitch: 120, force: 0.8 });
    studio.noise({
      volume: [
        [0, 0.1],
        [0.08, 1.6],
        [0.55, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 500],
          [0.15, 2200],
          [0.55, 700],
        ],
        0.6,
      ),
    });
  },
};

/** Six tons of oranges say no. */
const hitsBarge: SoundDesign = {
  name: "Schmugglerboot barge",
  seconds: 0.95,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.barrel, { pitch: 92, force: 1 });
    studio.strike(materials.sheet, { pitch: 230, force: 0.9, ringing: 0.6 });
    for (const [at, pitch] of [
      [0.05, 240],
      [0.13, 320],
      [0.24, 280],
    ] as const) {
      studio.strike(materials.wood, { at, pitch, force: 0.7 });
    }
  },
};

/** Now everybody on the canal knows who is out there tonight. */
const buoyRings: SoundDesign = {
  name: "Schmugglerboot buoy",
  seconds: 1,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 330, force: 0.8, ringing: 0.4 });
    for (const [at, force] of [
      [0.04, 1],
      [0.27, 0.6],
      [0.52, 0.35],
    ] as const) {
      studio.strike(materials.crackedBell, { at, pitch: 740, force });
    }
  },
};

const bargeHorn: SoundDesign = {
  name: "Schmugglerboot horn",
  seconds: 1.1,
  level: "EVENT",
  build(studio) {
    for (const pitch of [147, 185, 220]) {
      studio.tone({
        pitch: [
          [0, pitch * 0.96],
          [0.12, pitch],
          [1, pitch * 0.99],
        ],
        shape: "sawtooth",
        volume: [
          [0, 0.02],
          [0.09, 0.8],
          [0.8, 0.7],
          [1.05, 0],
        ],
        into: studio.dirt(2, studio.filter("lowpass", 1500, 0.8)),
      });
    }
  },
};

/** Two tons of oak that somebody has to push. */
const gateOpens: SoundDesign = {
  name: "Schmugglerboot gate",
  seconds: 1.9,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 150, force: 1 });
    studio.strike(materials.iron, { at: 0.04, pitch: 380, force: 0.7 });
    studio.tone({
      at: 0.15,
      pitch: [
        [0, 210],
        [0.5, 265],
        [1, 190],
        [1.5, 300],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.02],
        [0.2, 0.5],
        [1.2, 0.4],
        [1.6, 0],
      ],
      into: studio.flutter(
        [
          [0, 17],
          [1.5, 34],
        ],
        0.95,
        studio.filter("bandpass", 1000, 1.4),
      ),
    });
    studio.noise({
      at: 0.2,
      volume: [
        [0, 0.05],
        [0.5, 0.5],
        [1.6, 0],
      ],
      into: studio.filter("bandpass", 1300, 0.6),
    });
  },
};

/** The bow of a barge is this far away when it sounds its horn, in meters. */
const hornDistance = 13;
/** From the middle of the picture to its edge. */
const halfWidth = 8;

export function createSmugglerBoatSounds(canal: Canal): MinigameSounds {
  const { crews } = canal.details;
  const boatOf = (pawns: readonly Pawn[], team: number) =>
    pawns[crews[team]?.[0] ?? -1];
  /** The camera follows the own boat, and so do the ears. */
  const findListener = (pawns: readonly Pawn[], own: number): number => {
    const places = crews.map((_, team) => boatOf(pawns, team)?.x ?? 0);
    if (own < 0) return Math.max(...places) + 3;
    return (places[findBench(canal.details, own).team] ?? 0) + 3;
  };
  /** How far the next barge is from the first boat, for each of them. */
  const findDistances = (pawns: readonly Pawn[], step: number) => {
    const first = Math.max(
      ...crews.map((_, team) => boatOf(pawns, team)?.x ?? 0),
    );
    return canal
      .hazardsAt(step)
      .filter(({ kind }) => kind === "BARGE")
      .map(({ id, x }) => ({
        id,
        x,
        distance: x - smugglerBoat.barge.halfWidth - first - bowLength,
      }));
  };

  return {
    designs: [oarPulls, bothPull, hitsBarge, buoyRings, bargeHorn, smallSplash],
    music: trackMusic,
    // Whoever rows does not walk.
    hasSteps: false,
    findPan: ({ x }, { pawns }, own) =>
      panOf(x - findListener(pawns, own), halfWidth),

    play(speaker, { now, before, own }) {
      if (now.phase !== "PLAYING") return;
      const listenerX = findListener(now.pawns, own);
      const ownTeam = own < 0 ? undefined : findBench(canal.details, own).team;
      crews.forEach((_, team) => {
        const boat = boatOf(now.pawns, team);
        if (!boat) return;
        const isOwn = ownTeam === undefined || team === ownTeam;
        const place = {
          volume: isOwn ? 1 : 0.5,
          pan: panOf(boat.x - listenerX, halfWidth),
        };
        const [state, last] = [now, before].map(({ pawns }) =>
          canal.readBoat(pawns, team),
        );
        if (!state || !last) return;
        const [left, right] = state.oars;
        const isTogether =
          state.pulls.every((isPulling) => isPulling) &&
          Math.abs(left - right) < smugglerBoat.oar.togetherness;
        const newPulls = state.pulls.filter(
          (isPulling, side) => isPulling && !last.pulls[side],
        );
        if (newPulls.length > 0) {
          speaker.play(isTogether ? bothPull : oarPulls, place);
        }
        if (state.daze > last.daze) {
          const isBuoy = state.rest > last.rest;
          speaker.play(isBuoy ? buoyRings : hitsBarge, place);
          speaker.play(smallSplash, { ...place, delay: 0.12 });
        }
      });

      const [opened = 0, wasOpened = 0] = [now, before].map(({ pawns }) =>
        canal.readLock(pawns),
      );
      if (opened > 0 && wasOpened === 0) {
        const pan = panOf(smugglerBoat.lock.x - listenerX, halfWidth);
        speaker.play(gateOpens, { pan });
      }

      const lastDistances = findDistances(before.pawns, before.step);
      for (const { id, x, distance } of findDistances(now.pawns, now.step)) {
        const last = lastDistances.find((barge) => barge.id === id);
        if (!last || distance > hornDistance) continue;
        if (last.distance <= hornDistance) continue;
        speaker.play(bargeHorn, { pan: panOf(x - listenerX, halfWidth) });
      }
    },
  };
}
