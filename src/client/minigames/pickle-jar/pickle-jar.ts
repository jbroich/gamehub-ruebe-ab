import {
  createPickleJarPawns,
  findLevel,
  isLying,
  Jar,
  pickleJar as rules,
  type PickleJarDetails,
} from "../../../shared/minigames/pickle-jar.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatPickleJar } from "./flat-picture.ts";
import { createPickleJarSounds } from "./sounds.ts";
import { rideAlong } from "./ride.ts";

/** For so many steps, something is news. */
const newsSteps = 1.6 * stepsPerSecond;
const lastCallSteps = 6 * stepsPerSecond;

export const pickleJar: Minigame = {
  title: "Gurkenglas",
  motto: "Der Essig steigt. Rette dich auf die Scheiben",
  explanation:
    "Raus ist hier keiner, aber wer im Essig liegt, wird sauer. Jede Scheibe säuft unter dir ab, zu zweit doppelt so schnell. Wer am wenigsten sauer ist, gewinnt.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen, und im Essig paddeln" },
    { keys: "Leertaste", meaning: "Springen, auch raus aus dem Essig" },
    { keys: "Umschalt oder J", meaning: "Schubsen, wer dir die Scheibe klaut" },
  ],
  verdicts: { winner: "Kaum sauer", others: "Eingelegt" },

  // Nobody ever is, that is what the vinegar is for.
  describeExit: () => "",

  start(details) {
    const jar = new Jar(details as PickleJarDetails);
    return {
      move: jar.move,
      waitingPawns: createPickleJarPawns(jar),
      update(news) {
        jar.details = news as PickleJarDetails;
      },
      adjust: (pawn, seenStep, step) => rideAlong(pawn, jar, seenStep, step),
      readMeter: ({ step }) => ({
        value: `${Math.floor(findLevel(step) * 100)} %`,
        caption: "voll",
      }),
      describePawn,
      tellNews: (moment) => tellNews(jar, moment),
      async loadScenery() {
        const { buildPickleJarScenery, fieldOfView } =
          await import("../../scene/pickle-jar/pickle-jar-scenery.ts");
        return { build: buildPickleJarScenery(jar), fieldOfView };
      },
      flatPicture: createFlatPickleJar(jar),
      sounds: createPickleJarSounds(jar),
    };
  },
};

function describePawn(position: number, { phase, pawns }: Moment): string {
  const pawn = pawns[position];
  if (!pawn) return "";
  const sourness = Math.round(pawn.sourness ?? 0);
  const isPaddling = phase === "PLAYING" && isLying(pawn);
  if (sourness === 0 && !isPaddling) return "noch trocken";
  return `${sourness} % sauer`;
}

function tellNews(jar: Jar, { phase, step }: Moment): string {
  if (phase !== "PLAYING") return "";
  if (step > rules.lastStep - lastCallSteps) return "Gleich ist das Glas voll!";
  const isNews = jar.lossSteps.some(
    (lossStep) => step >= lossStep && step < lossStep + newsSteps,
  );
  return isNews ? "Wieder eine Scheibe weniger." : "";
}
