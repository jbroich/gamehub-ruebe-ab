import {
  type BeltThing,
  type GoodsKind,
  type Shift,
  shiftSteps,
} from "../../../shared/minigames/foreman.ts";
import { hasFallen, stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import {
  barrelLands,
  beltRuns,
  beltStops,
  crateLands,
  fridgeLands,
  recordedBeltSpeed,
} from "../../sound/effects/goods.ts";
import { tick } from "../../sound/effects/house.ts";
import { materials } from "../../sound/materials.ts";
import {
  hasPassed,
  type MinigameSounds,
  trackMusic,
} from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** The cabin lets go, and from here on it is somebody else's problem. */
const cabinLetsGo: SoundDesign = {
  name: "Schichtleiter lets go",
  seconds: 0.75,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.iron, { pitch: 430, force: 0.9, ringing: 0.4 });
    studio.strike(materials.iron, { at: 0.05, pitch: 610, force: 0.5 });
    // Falls as long as the rules say.
    studio.noise({
      at: 0.28,
      volume: [
        [0, 0.03],
        [0.4, 0.5],
        [0.46, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0.28, 1900],
          [0.74, 600],
        ],
        1.3,
      ),
    });
  },
};

/** The container at the end of the belt takes everybody. */
const intoContainer: SoundDesign = {
  name: "Schichtleiter container",
  seconds: 0.95,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.barrel, { pitch: 70, force: 1, ringing: 1.4 });
    studio.strike(materials.sheet, { pitch: 190, force: 0.9, ringing: 0.8 });
    // Whatever was in there before makes room.
    for (let piece = 0; piece < 9; piece++) {
      studio.strike(piece % 3 === 0 ? materials.glass : materials.wood, {
        at: 0.05 + piece * 0.045 + studio.between(0, 0.02),
        pitch: piece % 3 === 0 ? studio.between(1500, 2400) : 330 + piece * 21,
        force: 0.7 - piece * 0.06,
        ringing: 0.6,
      });
    }
  },
};

/** The hooter of the hall. Nobody ever hated it at this time of the day. */
const shiftEnds: SoundDesign = {
  name: "Schichtleiter end of the shift",
  seconds: 1.5,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    const horn = studio.dirt(4, studio.filter("lowpass", 1500, 1));
    for (const [pitch, volume] of [
      [196, 0.6],
      [233, 0.5],
    ] as const) {
      studio.tone({
        pitch: [
          [0, pitch * 0.7],
          [0.16, pitch],
          [1.15, pitch],
          [1.45, pitch * 0.62],
        ],
        shape: "sawtooth",
        volume: [
          [0, 0.05],
          [0.1, volume],
          [1.15, volume],
          [1.45, 0],
        ],
        into: horn,
      });
    }
  },
};

const landings: Readonly<Record<GoodsKind, SoundDesign>> = {
  CRATE: crateLands,
  BARREL: barrelLands,
  FRIDGE: fridgeLands,
};
/** The lighter it is, the higher it sounds when the cabin lets go. */
const releasePitch: Readonly<Record<GoodsKind, number>> = {
  CRATE: 1,
  BARREL: 1.15,
  FRIDGE: 0.72,
};
/** In meters from the middle to the edge of the picture, cabins included. */
const halfWidth = 9;
const lastSeconds = 5;

export function createForemanSounds(shift: Shift): MinigameSounds {
  const findPan = (x: number) => panOf(x, halfWidth);
  /** The last thing that was dropped and is already known. */
  let latestId: number | undefined;

  return {
    designs: [
      beltRuns,
      beltStops,
      cabinLetsGo,
      ...Object.values(landings),
      intoContainer,
      shiftEnds,
      tick,
    ],
    music: trackMusic,
    // The cabins hang on rails.
    hasSteps: (position) => position >= shift.leaderCount,
    findPan: ({ x }) => findPan(x),

    play(speaker, { now, before }) {
      const { step, pawns } = now;
      for (const [position, pawn] of pawns.entries()) {
        const last = before.pawns[position];
        if (!last || !hasFallen(pawn) || hasFallen(last)) continue;
        speaker.play(intoContainer, { pan: findPan(last.x) });
      }
      const happens = (at: number) => hasPassed(at, before.step, step);
      if (happens(shift.stopsAt)) {
        speaker.play(shift.stopsAt === shiftSteps ? shiftEnds : beltStops);
      }
      for (let seconds = lastSeconds; seconds > 0; seconds--) {
        const at = shiftSteps - seconds * stepsPerSecond;
        if (happens(at) && at < shift.stopsAt) {
          speaker.play(tick, { pitch: 1.4 - 0.06 * seconds });
        }
      }

      const things = shift.thingsAt(step);
      const newest = things.reduce((id, thing) => Math.max(id, thing.id), -1);
      for (const thing of things) {
        if (thing.id <= (latestId ?? newest) || thing.y === 0) continue;
        const pan = findPan(thing.x);
        speaker.play(cabinLetsGo, { pan, pitch: releasePitch[thing.kind] });
      }
      latestId = Math.max(latestId ?? -1, newest);
      const wasInAir = new Set(
        shift
          .thingsAt(before.step)
          .filter(isInAir)
          .map(({ id }) => id),
      );
      for (const thing of things) {
        if (isInAir(thing) || !wasInAir.has(thing.id)) continue;
        speaker.play(landings[thing.kind], { pan: findPan(thing.x) });
      }

      if (step === 0 || step >= shift.stopsAt) return;
      const speed = shift.speedAt(Math.ceil(step)) / recordedBeltSpeed;
      const volume = 0.75 * Math.min(1, step / 20);
      speaker.keep(beltRuns, { pitch: speed, volume });
    },
  };
}

function isInAir({ y }: BeltThing): boolean {
  return y > 0;
}
