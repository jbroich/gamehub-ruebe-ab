import {
  bellStep,
  hatches,
  isComplete,
  lastOrder as rules,
  type LastOrderDetails,
} from "../../../shared/minigames/last-order.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** Onto the plate with it. */
const grabs: SoundDesign = {
  name: "Letzte Bestellung grab",
  seconds: 0.28,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.glass, { pitch: 760, force: 0.7, ringing: 0.35 });
    studio.strike(materials.body, { pitch: 230, force: 0.7, ringing: 0.5 });
  },
};

/** Off somebody else's plate. The fork leaves a scratch. */
const steals: SoundDesign = {
  name: "Letzte Bestellung theft",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 1500],
        [0.16, 2300],
      ],
      shape: "triangle",
      volume: [
        [0, 0.4],
        [0.05, 0.7],
        [0.18, 0],
      ],
      into: studio.flutter(58, 0.6),
    });
    studio.strike(materials.glass, { pitch: 980, force: 0.8, ringing: 0.4 });
    studio.strike(materials.body, { at: 0.17, pitch: 210, force: 1 });
  },
};

/** Three seconds do not count, and nobody looks anyway. */
const fallsDown: SoundDesign = {
  name: "Letzte Bestellung on the floor",
  seconds: 0.35,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.body, { pitch: 165, force: 1 });
    studio.noise({
      volume: [
        [0, 0.8],
        [0.05, 0.5],
        [0.18, 0],
      ],
      into: studio.flutter(30, 0.6, studio.filter("bandpass", 1300, 0.9)),
    });
    studio.strike(materials.body, { at: 0.13, pitch: 190, force: 0.4 });
  },
};

/** Everything is there. Now run. */
const orderIsComplete: SoundDesign = {
  name: "Letzte Bestellung complete",
  seconds: 0.7,
  level: "EVENT",
  build(studio) {
    for (const [at, pitch] of [
      [0, 784],
      [0.09, 1175],
    ] as const) {
      studio.strike(materials.glass, { at, pitch, force: 0.9, ringing: 0.9 });
      studio.strike(materials.bone, { at, pitch: pitch / 1.5, force: 0.4 });
    }
  },
};

/** Through the hatch, and one more slip on the nail. */
const serves: SoundDesign = {
  name: "Letzte Bestellung served",
  seconds: 0.95,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.wood, { pitch: 210, force: 0.9 });
    studio.strike(materials.glass, { pitch: 620, force: 0.6, ringing: 0.4 });
    for (const at of [0.12, 0.25]) {
      studio.strike(materials.bell, {
        at,
        pitch: 1318,
        force: 0.8,
        ringing: 0.3,
      });
    }
  },
};

/** The large one. After that, everybody wants the same. */
const lastBell: SoundDesign = {
  name: "Letzte Bestellung the bell",
  seconds: 2.4,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    for (let swing = 0; swing < 5; swing++) {
      const at = swing * 0.3;
      const pitch = swing % 2 === 0 ? 523 : 494;
      const force = 1 - swing * 0.08;
      studio.strike(materials.bell, { at, pitch, force, ringing: 0.5 });
      studio.strike(materials.iron, { at, pitch: 1046, force: 0.5 });
    }
  },
};

/** In meters, from the middle to the edge of the picture. */
const halfWidth = 7;
/** News that come later than this belong to another moment, in steps. */
const longestDelay = stepsPerSecond / 2;

/** What the news say is to be seen at once, so it can be heard at once. */
export function createLastOrderSounds(
  readDetails: () => LastOrderDetails,
): MinigameSounds {
  let known = readDetails();

  return {
    designs: [grabs, steals, fallsDown, orderIsComplete, serves, lastBell],

    play(speaker, { now, before, own }) {
      const { phase, step, pawns } = now;
      const [details, last] = [readDetails(), known];
      known = details;
      if (phase !== "PLAYING") return;
      const placeOf = (position: number) => ({
        pan: panOf(pawns[position]?.x ?? 0, halfWidth),
        volume: position === own || own < 0 ? 1 : 0.5,
      });
      const isFresh = (at: number) => step - at < longestDelay;
      const countOn = ({ plates }: LastOrderDetails, position: number) =>
        plates[position]?.length ?? 0;

      const knownFlight = last.flights.at(-1)?.id ?? -1;
      const served = new Set<number>();
      for (const { id, step: at, from, to } of details.flights) {
        if (id <= knownFlight) continue;
        served.add(to);
        if (!isFresh(at)) continue;
        if ("pawn" in from) {
          // Whoever was robbed hears it as loudly as whoever did it.
          speaker.play(steals, placeOf(from.pawn === own ? own : to));
        } else {
          // The fuller the plate, the higher.
          const pitch = 0.85 + 0.13 * countOn(details, to);
          speaker.play(grabs, { ...placeOf(to), pitch });
        }
      }
      for (const { step: lostAt, x } of details.loose) {
        const landsAt = lostAt + rules.landingSteps;
        if (!hasPassed(landsAt, before.step, step)) continue;
        speaker.play(fallsDown, { pan: panOf(x, halfWidth) });
      }
      for (const position of details.plates.keys()) {
        const hasMore = countOn(details, position) > countOn(last, position);
        // What was picked up from the floor does not fly.
        if (hasMore && !served.has(position)) {
          speaker.play(grabs, { ...placeOf(position), pitch: 0.75 });
        }
        if (isComplete(details, position) && !isComplete(last, position)) {
          speaker.play(orderIsComplete, { ...placeOf(position), delay: 0.12 });
        }
      }
      for (const { by, hatch, step: at } of details.services.slice(
        last.services.length,
      )) {
        if (!isFresh(at)) continue;
        speaker.play(serves, {
          pan: panOf(hatches[hatch]?.x ?? 0, halfWidth),
          volume: by === own || own < 0 ? 1 : 0.6,
        });
      }
      if (details.isLast && !last.isLast && isFresh(bellStep)) {
        speaker.play(lastBell);
      }
    },
  };
}
