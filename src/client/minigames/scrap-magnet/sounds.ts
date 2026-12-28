import type { Scrapyard } from "../../../shared/minigames/scrap-magnet.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import {
  hasPassed,
  type MinigameSounds,
  trackMusic,
} from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import { findNewsStep } from "./shown-yard.ts";

/** Mains hum, as from every transformer that nobody should lean on. */
const currentHums: SoundDesign = {
  name: "Schrottmagnet current",
  seconds: 1,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    const steady = (volume: number) =>
      [
        [0, volume],
        [studio.seconds, volume],
      ] as const;
    for (const [pitch, volume] of [
      [100, 1],
      [200, 0.8],
      [300, 0.45],
      [600, 0.25],
    ] as const) {
      studio.tone({
        pitch,
        shape: "sawtooth",
        volume: steady(volume),
        into: studio.flutter(25, 0.35, studio.filter("lowpass", 1500)),
      });
    }
    studio.noise({
      volume: steady(0.16),
      into: studio.flutter(50, 0.9, studio.filter("bandpass", 3200, 1.4)),
    });
  },
};

/** A switch that takes two hands. */
const switchesOn: SoundDesign = {
  name: "Schrottmagnet switch on",
  seconds: 0.3,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.iron, { pitch: 240, force: 0.9, ringing: 0.3 });
    studio.tone({
      pitch: [
        [0.03, 60],
        [0.28, 190],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0],
        [0.05, 0.7],
        [0.3, 0],
      ],
      into: studio.filter("lowpass", 1300),
    });
  },
};

/** Whatever was up there comes down now. */
const switchesOff: SoundDesign = {
  name: "Schrottmagnet switch off",
  seconds: 0.45,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.iron, { pitch: 180, force: 0.8, ringing: 0.3 });
    studio.tone({
      pitch: [
        [0, 200],
        [0.4, 45],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.8],
        [0.45, 0],
      ],
      into: studio.filter("lowpass", 1100),
    });
  },
};

/** Somebody arrives up there with everything they have. */
const sticks: SoundDesign = {
  name: "Schrottmagnet clang",
  seconds: 0.9,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.iron, { pitch: 150, force: 1, ringing: 0.9 });
    studio.strike(materials.sheet, { at: 0.02, pitch: 310, force: 0.9 });
    studio.strike(materials.crackedBell, { at: 0.03, pitch: 420, force: 0.5 });
  },
};

/** One more piece. The scene of the frame adds the sparkle. */
const clinks: SoundDesign = {
  name: "Schrottmagnet piece",
  seconds: 0.3,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.iron, { pitch: 520, force: 0.7, ringing: 0.5 });
    studio.strike(materials.sheet, { at: 0.03, pitch: 760, force: 0.5 });
  },
};

/** Three pieces go in, and one cube comes out. */
const presses: SoundDesign = {
  name: "Schrottmagnet press",
  seconds: 1.1,
  level: "EVENT",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.5],
        [0.22, 0.2],
        [0.24, 0],
      ],
      into: studio.filter("highpass", 2600),
    });
    studio.strike(materials.iron, { at: 0.24, pitch: 95, force: 1 });
    for (let crack = 0; crack < 7; crack++) {
      studio.strike(materials.sheet, {
        at: 0.25 + crack * 0.035,
        pitch: studio.between(180, 520),
        force: 0.9 - crack * 0.1,
        ringing: 0.25,
      });
    }
    studio.strike(materials.bell, { at: 0.62, pitch: 880, force: 0.7 });
  },
};

const falls: SoundDesign = {
  name: "Schrottmagnet scrap falls",
  seconds: 0.6,
  level: "EVENT",
  build(studio) {
    for (let piece = 0; piece < 5; piece++) {
      studio.strike(materials.sheet, {
        at: piece ** 1.2 * 0.05,
        pitch: studio.between(230, 620),
        force: 0.9 - piece * 0.12,
        ringing: 0.4,
      });
    }
  },
};

export function createScrapMagnetSounds(yard: Scrapyard): MinigameSounds {
  const halfWidth = yard.plan.halfWidth + 1.5;

  return {
    designs: [
      currentHums,
      switchesOn,
      switchesOff,
      sticks,
      clinks,
      presses,
      falls,
    ],
    music: trackMusic,
    // Whoever rides on the magnet does not walk.
    hasSteps: (position) => !yard.isOperator(position),

    play(speaker, { now, before, own }) {
      if (now.phase !== "PLAYING") return;
      const magnet = yard.findMagnet(now.pawns);
      const last = yard.findMagnet(before.pawns);
      const pan = panOf(magnet.x, halfWidth);
      if (magnet.onSteps > 0) {
        // The emptier the battery, the deeper it hums.
        const pitch = 0.75 + 0.35 * magnet.battery;
        speaker.keep(currentHums, { pan, pitch, volume: 0.7 });
        if (last.onSteps === 0) speaker.play(switchesOn, { pan });
      } else if (last.onSteps > 0) {
        speaker.play(switchesOff, { pan });
        // As long as scrap needs to the ground.
        if (yard.stateAt(before.step).stuck.length > 0) {
          speaker.play(falls, { pan, delay: 0.32 });
        }
      }
      for (const [position, pawn] of now.pawns.entries()) {
        if (yard.isOperator(position)) continue;
        const place = {
          pan: panOf(pawn.x, halfWidth),
          volume: position === own || own < 0 ? 1 : 0.6,
        };
        const hasRide = pawn.ride !== undefined;
        if (hasRide && !before.pawns[position]?.ride) {
          speaker.play(sticks, place);
        }
        const [from, to] = [before, now].map((clock) =>
          findNewsStep(position, own, clock),
        ) as [number, number];
        const isNews = (step = -Infinity) => hasPassed(step, from, to);
        if (isNews(yard.findLatestDeliveryOf(position, to)?.step)) {
          speaker.play(presses, place);
        } else if (isNews(yard.findLatestPickup(position, to)?.step)) {
          const count = yard.stateAt(to).loads[position]?.length ?? 1;
          speaker.play(clinks, { ...place, pitch: 0.8 + 0.2 * count });
        }
      }
    },
  };
}
