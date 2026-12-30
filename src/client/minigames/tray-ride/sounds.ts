import type { HazardKind } from "../../../shared/minigames/ice-ramp.ts";
import { readTray, type TrayRun } from "../../../shared/minigames/tray-ride.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** A baking tray on ice: a hiss, and a thin sheet that never keeps still. */
const traySlides: SoundDesign = {
  name: "Schlittenfahrt slide",
  seconds: 1.2,
  level: "DETAIL",
  isLoop: true,
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.6],
        [studio.seconds, 0.6],
      ],
      into: studio.filter("bandpass", 1900, 0.7),
    });
    for (let bump = 0; bump < studio.seconds * 10; bump++) {
      studio.strike(materials.sheet, {
        at: bump / 10 + (bump % 3) * 0.012,
        pitch: 330 + ((bump * 7) % 5) * 45,
        force: 0.12 + 0.05 * (bump % 2),
        ringing: 0.2,
      });
    }
  },
};

/** Across the ice instead of along it. */
const trayCarves: SoundDesign = {
  name: "Schlittenfahrt carve",
  seconds: 0.42,
  level: "DETAIL",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.05],
        [0.06, 1],
        [0.4, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 2600],
          [0.4, 1300],
        ],
        1.6,
      ),
    });
  },
};

const trayRams: SoundDesign = {
  name: "Schlittenfahrt ram",
  seconds: 0.6,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 420, force: 1, ringing: 0.9 });
    studio.strike(materials.sheet, {
      at: 0.03,
      pitch: 610,
      force: 0.7,
      ringing: 0.7,
    });
    studio.strike(materials.body, { pitch: 170, force: 0.8 });
  },
};

/** Whoever goes for somebody has to breathe out first. */
const trayLunges: SoundDesign = {
  name: "Schlittenfahrt lunge",
  seconds: 0.26,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.05],
        [0.05, 1],
        [0.25, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 700],
          [0.2, 1700],
        ],
        1.4,
      ),
    });
    studio.strike(materials.sheet, { pitch: 520, force: 0.35, ringing: 0.3 });
  },
};

const intoIce: SoundDesign = {
  name: "Schlittenfahrt ice",
  seconds: 0.75,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.body, { pitch: 140, force: 1 });
    for (const [at, pitch, force] of [
      [0, 1500, 1],
      [0.02, 2300, 0.8],
      [0.09, 1900, 0.5],
      [0.17, 2700, 0.4],
      [0.29, 2100, 0.3],
    ] as const) {
      studio.strike(materials.glass, { at, pitch, force, ringing: 0.4 });
    }
  },
};

/** Forty pounds of frozen meat. */
const intoHam: SoundDesign = {
  name: "Schlittenfahrt ham",
  seconds: 0.7,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.body, { pitch: 160, force: 0.8 });
    studio.strike(materials.wood, { pitch: 260, force: 1 });
    studio.strike(materials.wood, { at: 0.02, pitch: 520, force: 0.8 });
    // The chain only finds out about it afterwards.
    for (let link = 0; link < 5; link++) {
      studio.strike(materials.iron, {
        at: 0.09 + link * 0.07,
        pitch: 900 + (link % 2) * 260,
        force: 0.35 - link * 0.05,
        ringing: 0.2,
      });
    }
  },
};

const intoForklift: SoundDesign = {
  name: "Schlittenfahrt forklift",
  seconds: 0.95,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.iron, { pitch: 190, force: 1, ringing: 0.9 });
    studio.strike(materials.sheet, { at: 0.02, pitch: 300, force: 0.8 });
    // It hoots at whoever does that.
    for (const at of [0.22, 0.48]) {
      for (const pitch of [392, 494]) {
        studio.tone({
          at,
          pitch,
          shape: "square",
          volume: [
            [0, 0.02],
            [0.02, 0.32],
            [0.14, 0.3],
            [0.18, 0],
          ],
          into: studio.filter("lowpass", 1700),
        });
      }
    }
  },
};

const intoGap: SoundDesign = {
  name: "Schlittenfahrt gap",
  seconds: 0.6,
  level: "EVENT",
  build(studio) {
    for (const [at, pitch, force] of [
      [0, 260, 1],
      [0.1, 210, 0.8],
      [0.24, 330, 0.6],
    ] as const) {
      studio.strike(materials.sheet, { at, pitch, force, ringing: 0.4 });
      studio.strike(materials.body, { at, pitch: pitch / 2, force });
    }
  },
};

const crashes: Record<HazardKind, SoundDesign> = {
  BLOCK: intoIce,
  HAM: intoHam,
  FORKLIFT: intoForklift,
  GAP: intoGap,
};

const trayLands: SoundDesign = {
  name: "Schlittenfahrt landing",
  seconds: 0.4,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 240, force: 0.9, ringing: 0.6 });
    studio.strike(materials.sheet, {
      at: 0.08,
      pitch: 310,
      force: 0.4,
      ringing: 0.4,
    });
  },
};

/** The wind, all of a sudden: a deep rush that rises. */
const trayRushes: SoundDesign = {
  name: "Schlittenfahrt rush",
  seconds: 0.7,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.05],
        [0.12, 1],
        [0.68, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 320],
          [0.25, 1100],
          [0.68, 500],
        ],
        1.1,
      ),
    });
    studio.strike(materials.sheet, { pitch: 260, force: 0.5, ringing: 0.4 });
  },
};

/** All of them were empty, luckily. */
const intoBoxes: SoundDesign = {
  name: "Schlittenfahrt boxes",
  seconds: 0.9,
  level: "EVENT",
  build(studio) {
    for (const [at, pitch, force] of [
      [0, 150, 1],
      [0.05, 210, 0.8],
      [0.16, 180, 0.6],
      [0.31, 240, 0.5],
      [0.5, 190, 0.35],
    ] as const) {
      studio.strike(materials.body, { at, pitch, force: 0.6 * force });
      studio.strike(materials.wood, { at, pitch: 2 * pitch, force });
      studio.noise({
        at,
        volume: [
          [0, force],
          [0.12, 0],
        ],
        into: studio.filter("bandpass", 1300, 0.8),
      });
    }
  },
};

/** From the middle of the picture to its edge. */
const halfWidth = 8;
/** In meters per second */
const usualSpeed = 8.5;
/** Faster than this to the side, everybody hears it. */
const carvingSpeed = 3.6;

export function createTrayRideSounds({ ramp }: TrayRun): MinigameSounds {
  const findSide = ({ x, z }: { x: number; z: number }) =>
    panOf(x - ramp.centerAt(-z), halfWidth);
  return {
    designs: [
      traySlides,
      trayCarves,
      trayRams,
      trayLunges,
      trayLands,
      trayRushes,
      ...Object.values(crashes),
      intoBoxes,
    ],
    // The trays do all the work.
    hasSteps: false,
    findPan: (pawn) => findSide(pawn),

    play(speaker, { now, before, own }) {
      for (const [position, pawn] of now.pawns.entries()) {
        const last = before.pawns[position];
        if (!last) continue;
        // All of them are in the picture, but one of them matters most.
        const isOwn = position === own;
        const place = { volume: isOwn ? 1 : 0.55, pan: findSide(pawn) };
        const [tray, wasTray] = [readTray(pawn), readTray(last)];
        const speed = -pawn.velocityZ;
        const isInAir = pawn.velocityY !== 0;
        if (!isInAir && speed > 1) {
          const volume = isOwn ? 0.8 : 0.25;
          const pitch = Math.min(1.6, Math.max(0.6, speed / usualSpeed));
          speaker.keep(traySlides, {
            ...place,
            volume,
            pitch,
            voice: position,
          });
        }
        if (
          isOwn &&
          Math.abs(pawn.velocityX) > carvingSpeed &&
          Math.abs(last.velocityX) <= carvingSpeed
        ) {
          speaker.play(trayCarves, place);
        }
        if (tray.crash && !wasTray.crash) {
          speaker.play(crashes[tray.crash], place);
        }
        if (pawn.shovedBy !== undefined && last.shovedBy === undefined) {
          speaker.play(trayRams, place);
        }
        const hasBegunToTurn = tray.trick > wasTray.trick;
        if (
          hasBegunToTurn ||
          pawn.shoveCoolDownSteps > last.shoveCoolDownSteps
        ) {
          speaker.play(trayLunges, place);
        }
        const hasLanded = last.velocityY !== 0 && !isInAir;
        if (hasLanded && !tray.crash) speaker.play(trayLands, place);
        // Bare ice renews the boost in every step, and that is heard only once.
        if (tray.boost > wasTray.boost && wasTray.boost < 9) {
          speaker.play(trayRushes, place);
        }
        const hasStopped = tray.place > 0 && speed < 4 && last.velocityZ < -4;
        if (hasStopped) speaker.play(intoBoxes, place);
      }
    },
  };
}
