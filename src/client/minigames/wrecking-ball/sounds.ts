import {
  type Ball,
  type Packet,
  wreckingBall as rules,
} from "../../../shared/minigames/wrecking-ball.ts";
import { hasFallen, stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { cashCaught } from "../../sound/effects/board.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** Two tons of iron meet a vegetable. This is what the game is played for. */
const dong: SoundDesign = {
  name: "Abrissbirne DONG",
  seconds: 2.4,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    // Hollow, a bit out of tune, and much too long.
    for (const [ratio, volume, seconds] of [
      [1, 1, 2.3],
      [1.007, 0.7, 2.1],
      [2.02, 0.75, 1.5],
      [2.74, 0.55, 1.1],
      [4.07, 0.4, 0.7],
      [5.43, 0.25, 0.4],
    ] as const) {
      studio.tone({
        pitch: [
          [0, 158 * ratio],
          [0.05, 147 * ratio],
          [seconds, 146 * ratio],
        ],
        volume: [
          [0, volume],
          [seconds * 0.35, volume * 0.4],
          [seconds, 0],
        ],
        into: studio.dirt(2),
      });
    }
    studio.strike(materials.iron, { pitch: 420, force: 1, ringing: 0.5 });
    studio.strike(materials.wood, { pitch: 190, force: 1 });
    studio.noise({
      volume: [
        [0, 0.9],
        [0.05, 0],
      ],
      into: studio.filter("bandpass", 1500, 0.6),
    });
  },
};

/** Somebody leaves the roof, and gets smaller and smaller. */
const fliesOff: SoundDesign = {
  name: "Abrissbirne flight",
  seconds: 0.95,
  level: "ACTION",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 420],
        [0.12, 1250],
        [0.88, 330],
      ],
      volume: [
        [0, 0.3],
        [0.1, 1],
        [0.5, 0.5],
        [0.9, 0],
      ],
      vibrato: {
        perSecond: 9,
        depth: [
          [0, 0.01],
          [0.9, 0.08],
        ],
      },
    });
  },
};

/** The air makes room, because it has to. Runs as fast as the ball. */
const ballSwings: SoundDesign = {
  name: "Abrissbirne swing",
  seconds: 2,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    const steady = (volume: number) =>
      [
        [0, volume],
        [studio.seconds, volume],
      ] as const;
    studio.noise({
      volume: steady(1),
      into: studio.flutter(3, 0.3, studio.filter("bandpass", 520, 0.9)),
    });
    studio.noise({
      volume: steady(0.4),
      into: studio.flutter(8.5, 0.5, studio.filter("bandpass", 1500, 1.2)),
    });
    studio.tone({
      pitch: 92,
      shape: "sawtooth",
      volume: steady(0.25),
      into: studio.flutter(8.5, 0.6, studio.filter("lowpass", 700, 0.8)),
    });
  },
};

/** A whole week of work, in coins, in a paper bag. */
const packetLands: SoundDesign = {
  name: "Abrissbirne pay packet",
  seconds: 0.45,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 260, force: 0.6, ringing: 0.35 });
    studio.strike(materials.wood, { pitch: 200, force: 0.6 });
    for (let coin = 0; coin < 7; coin++) {
      studio.strike(materials.coin, {
        at: 0.01 + coin * 0.034,
        pitch: studio.between(2100, 3300),
        force: 0.7 - coin * 0.08,
        ringing: 0.5,
      });
    }
  },
};

/** Nobody wanted it, so now nobody has it. */
const packetBursts: SoundDesign = {
  name: "Abrissbirne packet bursts",
  seconds: 0.6,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.12, 0],
      ],
      into: studio.flutter(60, 0.7, studio.filter("bandpass", 2300, 0.8)),
    });
    for (let coin = 0; coin < 8; coin++) {
      studio.strike(materials.coin, {
        at: 0.04 + coin ** 1.3 * 0.028,
        pitch: studio.between(1900, 3000),
        force: 0.6 - coin * 0.05,
        ringing: 0.5,
      });
    }
  },
};

/** In meters. The ball turns around right behind the edge of the picture. */
const halfWidth = 8;
/** In meters per second, as fast as the ball gets in its last swing. */
const fastestBall =
  (Math.PI * rules.turnX * stepsPerSecond) / rules.lastSwingSteps;
/** News that come later than this belong to another moment, in steps. */
const longestDelay = 0.5 * stepsPerSecond;

export function createWreckingBallSounds(ball: Ball): MinigameSounds {
  /** The packets whose end was heard, by their swings and places. */
  const gone = new Set<string>();

  function findEnd({ taken, smashedAt }: Packet, step: number) {
    if (taken) return { at: taken.step, by: taken.by };
    return step >= smashedAt ? { at: smashedAt, by: undefined } : undefined;
  }

  return {
    designs: [
      dong,
      fliesOff,
      ballSwings,
      packetLands,
      packetBursts,
      cashCaught,
    ],

    play(speaker, { now, before, own }) {
      const { phase, step, pawns } = now;
      for (const [position, pawn] of pawns.entries()) {
        const last = before.pawns[position];
        if (!last || !hasFallen(pawn) || hasFallen(last)) continue;
        const pan = panOf(last.x, halfWidth);
        speaker.play(dong, { pan, pitch: position === own ? 0.9 : 1 });
        speaker.play(fliesOff, { pan, delay: 0.08 });
      }
      if (phase !== "PLAYING") return;

      const [place, last] = [ball.placeAt(step), ball.placeAt(step - 1)];
      const way = Math.hypot(place.x - last.x, place.y - last.y);
      const speed = Math.min(1, (way * stepsPerSecond) / fastestBall);
      speaker.keep(ballSwings, {
        pan: panOf(place.x, halfWidth),
        volume: speed ** 1.4,
        pitch: 0.6 + 0.8 * speed,
      });

      for (const packet of ball.details.packets) {
        const pan = panOf(packet.x, halfWidth);
        if (hasPassed(packet.landsAt, before.step, step)) {
          speaker.play(packetLands, { pan });
        }
        const end = findEnd(packet, step);
        const name = `${packet.swing} ${packet.x}`;
        if (!end || gone.has(name)) continue;
        gone.add(name);
        if (step - end.at > longestDelay) continue;
        if (end.by === undefined) speaker.play(packetBursts, { pan });
        else {
          const volume = end.by === own || own < 0 ? 1 : 0.6;
          speaker.play(cashCaught, { pan, volume });
        }
      }
    },
  };
}
