import {
  bellStep,
  type Deed,
  lastOrder as rules,
  type LastOrderDetails,
  planKitchen,
} from "../../../shared/minigames/last-order.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";

/** Out of the crate with it. */
const grabs: SoundDesign = {
  name: "Letzte Bestellung grab",
  seconds: 0.28,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.glass, { pitch: 760, force: 0.7, ringing: 0.35 });
    studio.strike(materials.body, { pitch: 230, force: 0.7, ringing: 0.5 });
  },
};

/** Off somebody else's counter. The fork leaves a scratch. */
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

/** Onto the own counter, and it rings a little. */
const brings: SoundDesign = {
  name: "Letzte Bestellung delivery",
  seconds: 0.6,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 190, force: 1 });
    studio.strike(materials.glass, {
      at: 0.05,
      pitch: 784,
      force: 0.9,
      ringing: 0.8,
    });
  },
};

/** Off to the guests, and one more slip on the nail. */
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

/** News that come later than this belong to another moment, in steps. */
const longestDelay = stepsPerSecond / 2;

/** What the news say is to be seen at once, so it can be heard at once. */
export function createLastOrderSounds(
  readDetails: () => LastOrderDetails,
  figureCount: number,
): MinigameSounds {
  const { halfWidth, counters } = planKitchen(figureCount);
  let latest = readDetails().deeds.at(-1)?.id ?? -1;

  return {
    designs: [grabs, steals, fallsDown, brings, serves, lastBell],

    play(speaker, { now, before, own }) {
      const { phase, step, pawns } = now;
      const details = readDetails();
      const news = details.deeds.filter(({ id }) => id > latest);
      latest = news.at(-1)?.id ?? latest;
      if (phase !== "PLAYING") return;

      const playDeed = ({ what, by, victim, kind }: Deed) => {
        // Whoever was robbed hears it as loudly as whoever did it.
        const isOwn = own < 0 || own === by || own === victim;
        const volume = isOwn ? 1 : 0.4;
        const pan = panOf(pawns[by]?.x ?? 0, halfWidth);
        const atCounter = {
          pan: panOf(counters[by]?.x ?? 0, halfWidth),
          volume,
        };
        if (what === "TAKE" || what === "PICK") {
          speaker.play(grabs, { pan, volume, pitch: 0.9 + kind * 0.05 });
        } else if (what === "STEAL") {
          speaker.play(steals, { pan, volume });
        } else if (what === "BRING") {
          // The fuller the counter, the higher.
          const count = details.served[by]?.length ?? 0;
          speaker.play(brings, { ...atCounter, pitch: 0.9 + 0.14 * count });
        } else if (what === "FINISH") {
          speaker.play(serves, { ...atCounter, delay: 0.1 });
        }
      };
      for (const deed of news) {
        if (step - deed.step < longestDelay) playDeed(deed);
      }
      for (const { step: lostAt, x } of details.loose) {
        const landsAt = lostAt + rules.landingSteps;
        if (!hasPassed(landsAt, before.step, step)) continue;
        speaker.play(fallsDown, { pan: panOf(x, halfWidth) });
      }
      if (hasPassed(bellStep, before.step, step)) speaker.play(lastBell);
    },
  };
}
