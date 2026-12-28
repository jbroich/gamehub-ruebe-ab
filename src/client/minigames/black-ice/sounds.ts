import {
  blackIce as rules,
  type IceBlock,
  type IceRink,
} from "../../../shared/minigames/black-ice.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { splash } from "../../sound/effects/water.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import { findTilt, listShownBlocks } from "./shown-blocks.ts";

/** A hundredweight of ice takes off. */
const pushes: SoundDesign = {
  name: "Glatteis push",
  seconds: 0.35,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 120, force: 1, ringing: 0.4 });
    studio.noise({
      volume: [
        [0, 0.4],
        [0.05, 1],
        [0.35, 0],
      ],
      into: studio.filter("bandpass", 2300, 0.8),
    });
  },
};

/** Ice on ice. Runs as fast as the block. */
const slides: SoundDesign = {
  name: "Glatteis slide",
  seconds: 1,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    const steady = (volume: number) =>
      [
        [0, volume],
        [studio.seconds, volume],
      ] as const;
    studio.noise({
      volume: steady(1),
      into: studio.flutter(21, 0.4, studio.filter("bandpass", 2700, 0.9)),
    });
    studio.noise({
      volume: steady(0.5),
      into: studio.filter("lowpass", 420),
    });
  },
};

/** The best sound of all: two blocks that want the same place. */
const cracks: SoundDesign = {
  name: "Glatteis blocks crash",
  seconds: 0.6,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.bone, { pitch: 310, force: 1, ringing: 0.6 });
    studio.strike(materials.wood, { pitch: 95, force: 1, ringing: 0.5 });
    studio.strike(materials.glass, { at: 0.01, pitch: 1150, force: 0.7 });
    for (let splinter = 0; splinter < 6; splinter++) {
      studio.strike(materials.glass, {
        at: 0.06 + splinter ** 1.3 * 0.04,
        pitch: studio.between(1900, 3600),
        force: 0.4 - splinter * 0.05,
        ringing: 0.3,
      });
    }
  },
};

/** Nobody should stand on that. */
const creaks: SoundDesign = {
  name: "Glatteis thin ice",
  seconds: 0.5,
  level: "ACTION",
  build(studio) {
    for (let crack = 0; crack < 5; crack++) {
      studio.strike(materials.bone, {
        at: crack ** 0.8 * 0.1,
        pitch: studio.between(420, 900),
        force: 0.35 + crack * 0.13,
        ringing: 0.25,
      });
    }
  },
};

/** The whole plate leans over. */
const tips: SoundDesign = {
  name: "Glatteis plate tips over",
  seconds: 1.1,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 58],
        [0.5, 96],
        [1.05, 60],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.6],
        [0.3, 1],
        [1.1, 0],
      ],
      into: studio.flutter(19, 0.6, studio.filter("lowpass", 700)),
    });
    studio.strike(materials.iron, { pitch: 130, force: 0.7, ringing: 0.6 });
  },
};

/** A change of speed that nobody can miss, in meters per second. */
const hardHit = 0.9;
const loudestHit = 5;
/** Slower than this, a block makes no noise. */
const slowestSlide = 0.3;
const waterline = -0.3;

export function createBlackIceSounds(
  rink: IceRink,
  readOwn: () => number,
): MinigameSounds {
  const halfWidth = rink.plateRadius + rules.homeDistance + 1;
  /** Which blocks were heard when they took off, creaked or went under. */
  const heard = new Set<string>();
  let shown = new Map<number, IceBlock>();

  function isNew(name: string): boolean {
    const isKnown = heard.has(name);
    heard.add(name);
    return !isKnown;
  }

  return {
    designs: [pushes, slides, cracks, creaks, tips, splash],

    play(speaker, { now, before }) {
      if (now.phase === "EXPLAINING") return;
      const own = readOwn();
      const blocks = listShownBlocks(rink, now, own);
      const tilt = findTilt(rink, now.step);
      if (tilt > 0 && findTilt(rink, before.step) === 0) speaker.play(tips);
      let hardest = { change: 0, x: 0 };
      for (const block of blocks) {
        const { id, owner, x, y, velocityX, velocityZ } = block;
        const last = shown.get(id);
        const pan = panOf(x, halfWidth);
        const volume = owner === own || own < 0 ? 1 : 0.6;
        const speed = Math.hypot(velocityX, velocityZ);
        if (isNew(`push ${id}`)) {
          speaker.play(pushes, { pan, volume, pitch: 0.8 + speed * 0.05 });
        }
        if (block.creaks > 0 && isNew(`creak ${id}`)) {
          speaker.play(creaks, { pan, volume });
        }
        if (last && last.y >= waterline && y < waterline) {
          speaker.play(splash, { pan, volume: 0.8 });
        }
        if (y === 0 && speed > slowestSlide && tilt === 0) {
          speaker.keep(slides, {
            pan,
            volume: Math.min(1, speed / 5) * volume * 0.6,
            pitch: 0.75 + speed * 0.06,
            voice: id,
          });
        }
        if (!last || tilt > 0) continue;
        const change = Math.hypot(
          velocityX - last.velocityX,
          velocityZ - last.velocityZ,
        );
        if (change > hardest.change) hardest = { change, x };
      }
      // Both of them are hit, but it is one sound.
      if (hardest.change > hardHit) {
        speaker.play(cracks, {
          pan: panOf(hardest.x, halfWidth),
          volume: 0.45 + 0.55 * Math.min(1, hardest.change / loudestHit),
          pitch: 1.1 - 0.03 * Math.min(loudestHit, hardest.change),
        });
      }
      shown = new Map(blocks.map((block) => [block.id, block]));
    },
  };
}
