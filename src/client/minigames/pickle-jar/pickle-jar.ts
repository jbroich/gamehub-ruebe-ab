import {
  createPickleJarPawns,
  findLevel,
  findRidden,
  isLying,
  Jar,
  pickleJar as rules,
  type PickleJarDetails,
} from "../../../shared/minigames/pickle-jar.ts";
import { findDistance } from "../../../shared/minigames/circle.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import type { Happening, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { pickleJarDemo } from "./demo.ts";
import { createFlatPickleJar } from "./flat-picture.ts";
import { createPickleJarSounds } from "./sounds.ts";
import { rideAlong } from "./ride.ts";

/** For so many steps, something is news. */
const newsSteps = 1.6 * stepsPerSecond;
const lastCallSteps = 6 * stepsPerSecond;
/** In percent. Nobody can read a number that changes all the time. */
const scoreStep = 5;
const dangerousSoak = 0.7;
const dangerousSoftness = 0.4;

export const pickleJar: Minigame = {
  title: "Gurkenglas",
  motto: "Der Essig steigt. Rette dich auf die Scheiben",
  goal: "Wer am Ende am wenigsten sauer ist, gewinnt.",
  explanation:
    "Sauer wird, wer im Essig liegt. Jede Scheibe säuft unter dir ab, zu zweit doppelt so schnell.",
  demo: pickleJarDemo,
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen und paddeln" },
    { keys: "Leertaste", meaning: "Springen" },
    { keys: "Umschalt oder J", meaning: "Schubsen" },
  ],
  verdicts: { winner: "Kaum sauer", others: "Eingelegt" },

  // Nobody ever is, that is what the vinegar is for.
  describeExit: () => "",

  start(details) {
    const jar = new Jar(details as PickleJarDetails);
    const reporter = new Reporter(jar);
    return {
      move: jar.move,
      waitingPawns: createPickleJarPawns(jar),
      join(own) {
        reporter.own = own;
      },
      update(news) {
        jar.details = news as PickleJarDetails;
      },
      adjust: (pawn, seenStep, step) => rideAlong(pawn, jar, seenStep, step),
      readMeter: ({ step }) => ({
        value: `${Math.floor(findLevel(step) * 100)} %`,
        caption: "voll",
      }),
      describePawn,
      readScore(position, { pawns }) {
        const sourness = pawns[position]?.sourness ?? 0;
        const value = Math.floor(sourness / scoreStep) * scoreStep;
        return { value, text: `${value} %`, isLowBest: true };
      },
      findHappenings: (moment, before) =>
        reporter.findHappenings(moment, before),
      findTarget: (own, moment) => findWayOut(jar, own, moment),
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

/** The slice below somebody, and whether it is high time to leave it. */
function findFooting(jar: Jar, pawn: Pawn, step: number) {
  const slice = findRidden(pawn, jar.slicesAt(step));
  const isSinking =
    slice !== undefined &&
    (slice.soak > dangerousSoak || slice.softness > dangerousSoftness);
  return { slice, isSinking };
}

/** To the closest slice that still carries somebody, if the own one does not. */
function findWayOut(
  jar: Jar,
  own: number,
  { pawns, step }: Moment,
): ScenePlace | undefined {
  const pawn = pawns[own];
  if (!pawn) return undefined;
  const { slice, isSinking } = findFooting(jar, pawn, step);
  if (!isLying(pawn) && !isSinking) return undefined;
  const [closest] = jar
    .slicesAt(step)
    .filter(
      (one) =>
        one.index !== slice?.index && !one.isUnder && one.soak < dangerousSoak,
    )
    .toSorted(
      (one, other) => findDistance(one, pawn) - findDistance(other, pawn),
    );
  return closest && [closest.x, closest.height, closest.z];
}

/** Tells who falls in, and the own player when their slice is about to sink. */
class Reporter {
  own = -1;
  readonly #jar: Jar;
  #isWarned = false;

  constructor(jar: Jar) {
    this.#jar = jar;
  }

  findHappenings({ phase, pawns, step }: Moment, before: Moment): Happening[] {
    if (phase !== "PLAYING") return [];
    const happenings = pawns.flatMap((pawn, position): Happening[] => {
      const last = before.pawns[position];
      // Hopping in the vinegar is no news.
      const isNews = last && !last.isWet && isLying(pawn) && !isLying(last);
      return isNews ? [{ kind: "HIT", position, text: "Platsch!" }] : [];
    });
    const pawn = pawns[this.own];
    if (!pawn) return happenings;
    const { slice, isSinking } = findFooting(this.#jar, pawn, step);
    if (isSinking && !this.#isWarned) {
      happenings.push({ kind: "WARN", position: this.own, text: "Spring!" });
    }
    // In the air above a sinking slice, nobody has to hear it once more.
    if (slice) this.#isWarned = isSinking;
    return happenings;
  }
}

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
