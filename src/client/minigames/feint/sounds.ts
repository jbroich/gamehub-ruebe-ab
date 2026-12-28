import { feint } from "../../../shared/minigames/feint.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { pounding, shrug } from "../../sound/effects/board.ts";
import { tick } from "../../sound/effects/house.ts";
import { materials } from "../../sound/materials.ts";
import { hasPassed, type MinigameSounds } from "../../sound/minigame-sounds.ts";
import type { FeintWatch } from "./feint-watch.ts";

/** Two sticks: choose, now. */
const roundOpens: SoundDesign = {
  name: "Finte round",
  seconds: 0.3,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.wood, { pitch: 480, force: 0.9, ringing: 0.7 });
    studio.strike(materials.wood, { at: 0.11, pitch: 600, force: 1 });
  },
};

/** Somebody has decided. What, that is nobody's business. */
const chosen: SoundDesign = {
  name: "Finte chosen",
  seconds: 0.25,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.bone, { pitch: 760, force: 0.8, ringing: 1.4 });
    studio.strike(materials.bone, { at: 0.04, pitch: 860, force: 0.6 });
    studio.strike(materials.bone, { at: 0.075, pitch: 800, force: 0.5 });
  },
};

/** A fist in a face. The more is behind it, the deeper. */
const punch: SoundDesign = {
  name: "Finte punch",
  seconds: 0.5,
  level: "SIGNAL",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.045, 0],
      ],
      into: studio.filter("bandpass", 1700, 0.6),
    });
    studio.tone({
      pitch: [
        [0, 270],
        [0.08, 88],
        [0.4, 62],
      ],
      volume: [
        [0, 1],
        [0.42, 0],
      ],
      into: studio.dirt(8, studio.filter("lowpass", 2200)),
    });
    studio.strike(materials.wood, { at: 0.01, pitch: 280, force: 1 });
  },
};

/** Both forearms up: that was nothing. */
const blocked: SoundDesign = {
  name: "Finte block",
  seconds: 0.4,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.iron, { pitch: 520, force: 0.8, ringing: 0.45 });
    studio.strike(materials.wood, { pitch: 230, force: 1, ringing: 0.7 });
    studio.strike(materials.bone, { at: 0.012, pitch: 980, force: 0.8 });
  },
};

/** A tooth, on its way across the yard. */
const toothFlies: SoundDesign = {
  name: "Finte tooth",
  seconds: 0.75,
  level: "ACTION",
  build(studio) {
    let at = 0.24;
    for (const distance of [0.15, 0.1, 0.065, 0.04, 0.03]) {
      studio.strike(materials.bone, {
        at,
        pitch: 2300,
        force: 0.3 + 4 * distance,
        ringing: 2,
      });
      at += distance;
    }
    studio.tone({
      pitch: [
        [0, 1300],
        [0.22, 2500],
      ],
      volume: [
        [0, 0.02],
        [0.05, 0.12],
        [0.22, 0],
      ],
    });
  },
};

/** Where the two stand in the picture. */
const pans = [-0.35, 0.35] as const;
/** What is left of the time to choose when the clock ticks. */
const tickShares = [0.36, 0.18] as const;
/** When everybody understands that nobody hit anybody, in seconds. */
const awkwardAt = 0.45;

export function createFeintSounds(watch: FeintWatch): MinigameSounds {
  /** The exchange that is being shown, and how far it has come. */
  let heard = { step: -1, seconds: 0 };
  let hadChosen: readonly boolean[] = [false, false];

  return {
    designs: [
      roundOpens,
      chosen,
      punch,
      blocked,
      toothFlies,
      pounding,
      shrug,
      tick,
    ],

    play(speaker, { now, before, own }) {
      const { opensAt, hasChosen } = watch.details;
      const isOpening = hasPassed(opensAt, before.step, now.step);
      if (isOpening && !watch.isDecided) speaker.play(roundOpens);
      // Everybody can see on the cards that somebody has decided. It sounds the
      // same for every move.
      for (const position of [0, 1] as const) {
        if (!hasChosen[position] || hadChosen[position]) continue;
        speaker.play(chosen, { pan: pans[position] });
      }
      hadChosen = hasChosen;

      const left = watch.findTimeLeft(now);
      const wasLeft = watch.findTimeLeft(before);
      const isDreaming = own >= 0 && !hasChosen[own === 0 ? 0 : 1];
      if (isDreaming && left !== undefined && wasLeft !== undefined) {
        for (const [index, share] of tickShares.entries()) {
          if (wasLeft > share && left <= share) {
            speaker.play(tick, { pitch: 1.1 + 0.15 * index });
          }
        }
      }

      const scene = watch.findScene(now);
      if (!scene) return;
      const { exchange, choreography, seconds } = scene;
      const { step } = exchange;
      const heardUntil = heard.step === step ? heard.seconds : -1;
      heard = { step, seconds };
      const lands = (at: number) => hasPassed(at, heardUntil, seconds);
      const { impacts } = choreography;
      for (const { at, target, loss, isBlocked } of impacts) {
        if (!lands(at)) continue;
        const pan = pans[target === 0 ? 0 : 1];
        if (isBlocked) {
          speaker.play(blocked, { pan });
          continue;
        }
        const weight = loss / feint.mostStrength;
        speaker.play(punch, {
          pan,
          pitch: 1.25 - 0.4 * weight,
          volume: 0.55 + 0.45 * weight,
        });
        for (let tooth = 0; tooth < loss; tooth++) {
          speaker.play(toothFlies, {
            pan,
            pitch: 1 + tooth * 0.12,
            delay: tooth * 0.07,
          });
        }
      }
      if (impacts.length === 0 && lands(awkwardAt)) speaker.play(shrug);
      const last = Math.max(0, ...impacts.map(({ at }) => at));
      // The whole yard has waited for this.
      if (watch.isDecided && last > 0 && lands(last + 0.25)) {
        speaker.play(pounding, { volume: 0.7 });
      }
    },
  };
}
