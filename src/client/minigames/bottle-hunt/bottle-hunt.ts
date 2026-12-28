import {
  type BottleHuntDetails,
  bottleHunt as rules,
  createAlleyMove,
  createBottleHuntPawns,
} from "../../../shared/minigames/bottle-hunt.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatBottleHunt } from "./flat-picture.ts";
import { createBottleHuntSounds } from "./sounds.ts";

/** For so many steps, something is news. */
const newsSteps = 1.8 * stepsPerSecond;
/** What a point is worth on every receipt, in cents. */
const deposit = 25;

/** What a page knows about the alley. The scene and the flat picture share it. */
export interface Alley {
  details: BottleHuntDetails;
}

export const bottleHunt: Minigame = {
  title: "Pfandjagd",
  motto: "Schlepp Flaschen zum Automaten",
  explanation:
    "Aufheben geht von allein. Viele auf einmal bringen mehr pro Flasche, machen aber langsam. Ein Schubs, und der halbe Turm liegt da. Und wenn der Automat klemmt, hilft nur Treten.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen und Flaschen einsammeln" },
    { keys: "Umschalt oder J", meaning: "Schubsen, und den Automaten treten" },
    { keys: "Leertaste", meaning: "Springen, dann geht ein Schubs daneben" },
  ],
  verdicts: { winner: "Schwimmt in Kleingeld", others: "Leergut" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, figureCount) {
    const alley: Alley = { details: details as BottleHuntDetails };
    return {
      move: createAlleyMove(figureCount),
      waitingPawns: createBottleHuntPawns(figureCount),
      update(news) {
        alley.details = news as BottleHuntDetails;
      },
      readMeter: ({ step }) => ({
        value: formatTime(
          Math.ceil(Math.max(0, rules.lastStep - step) / stepsPerSecond),
        ),
        caption: isFinal(step) ? "alles doppelt" : "bis Ladenschluss",
      }),
      describePawn: (position) =>
        formatMoney(alley.details.points[position] ?? 0),
      tellNews: (moment) => tellNews(alley, moment),
      async loadScenery() {
        const { buildBottleHuntScenery, fieldOfView } =
          await import("../../scene/bottle-hunt/bottle-hunt-scenery.ts");
        return { build: buildBottleHuntScenery(alley), fieldOfView };
      },
      flatPicture: createFlatBottleHunt(alley),
      sounds: createBottleHuntSounds(() => alley.details),
    };
  },
};

export function formatMoney(points: number): string {
  const euros = (points * deposit) / 100;
  return `${euros.toFixed(2).replace(".", ",")} €`;
}

function isFinal(step: number): boolean {
  return step > rules.lastStep - rules.finalSteps;
}

function tellNews(alley: Alley, { phase, step }: Moment): string {
  if (phase !== "PLAYING") return "";
  const finalStep = rules.lastStep - rules.finalSteps;
  if (isFinal(step) && step < finalStep + newsSteps) {
    return "Jetzt zählt alles doppelt!";
  }
  const { machines } = alley.details;
  const jammed = machines.findIndex(
    ({ kicksLeft, tookAt }) =>
      kicksLeft === rules.kicksNeeded && step < tookAt + newsSteps,
  );
  if (jammed < 0) return "";
  return `Der ${jammed === 0 ? "linke" : "rechte"} Automat klemmt. Tritt zu!`;
}
