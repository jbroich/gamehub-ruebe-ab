import {
  createKresseMove,
  createKressePawns,
  isMeant,
  isMistake,
  type KresseSaysDetails,
  orderCount,
  type Verdict,
} from "../../../shared/minigames/kresse-says.ts";
import type { Happening, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { kresseSaysDemo } from "./demo.ts";
import { createFlatKresseSays } from "./flat-picture.ts";
import {
  fallSteps,
  findShow,
  findShownScore,
  signSteps,
  verdictWords,
} from "./show.ts";
import { createKresseSaysSounds } from "./sounds.ts";

export const kresseSays: Minigame = {
  title: "Kresse sagt",
  motto: "Erst lesen, dann zucken",
  goal: "Steht da ZACK!, mach sofort, was der Pfeil zeigt.",
  demo: kresseSaysDemo,
  explanation:
    "Bei ZICK, SACK oder ganz ohne Wort rührst du dich nicht. Wer daneben liegt oder pennt, kriegt Kompost auf den Kopf und verliert einen Punkt.",
  keys: [
    {
      keys: "WASD oder Pfeile",
      meaning: "tun, was sie sagt",
      isStraight: true,
    },
  ],
  verdicts: { winner: "Aufs Wort", others: "Kompostiert" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, figureCount) {
    let known = details as KresseSaysDetails;
    const readDetails = () => known;
    return {
      move: createKresseMove(figureCount),
      waitingPawns: createKressePawns(figureCount),
      update(news) {
        known = news as KresseSaysDetails;
      },
      readMeter({ seenStep }) {
        const { number = 0 } = findShow(known, seenStep) ?? {};
        return { value: `${number + 1}/${orderCount}`, caption: "Befehl" };
      },
      readScore: (position, { seenStep }) => ({
        value: findShownScore(known, position, seenStep),
      }),
      findHappenings: (moment, before) => findHappenings(known, moment, before),
      describePawn: (position, moment) => describePawn(known, position, moment),
      tellNews: ({ seenStep }, names) => tellNews(known, seenStep, names),
      async loadScenery() {
        const { buildKresseSaysScenery, fieldOfView } =
          await import("../../scene/kresse-says/kresse-says-scenery.ts");
        return { build: buildKresseSaysScenery(readDetails), fieldOfView };
      },
      flatPicture: createFlatKresseSays(readDetails),
      sounds: createKresseSaysSounds(readDetails),
    };
  },
};

const mistakeWords: Partial<Record<Verdict, string>> = {
  WRONG: "Falsch!",
  LATE: "Zu lahm!",
  FOOLED: "Kein Zack!",
};

function findHappenings(
  { orders, results }: KresseSaysDetails,
  { seenStep }: Moment,
  { seenStep: seenBefore }: Moment,
): Happening[] {
  const isNew = (step: number) => step > seenBefore && step <= seenStep;
  return results.flatMap(({ verdicts }, number) => {
    const { endsAt = Infinity } = orders[number] ?? {};
    return verdicts.flatMap((verdict, position): Happening[] => {
      if (isMistake(verdict)) {
        const text = mistakeWords[verdict] ?? "";
        return isNew(endsAt + fallSteps)
          ? [{ kind: "HIT", position, text }]
          : [];
      }
      if (verdict === "CALM" || !isNew(endsAt)) return [];
      const isFirst = verdict === "FIRST";
      return [{ kind: "BRING", position, ...(isFirst && { text: "Erster!" }) }];
    });
  });
}

function describePawn(
  details: KresseSaysDetails,
  position: number,
  { phase, seenStep }: Moment,
): string {
  if (phase === "EXPLAINING") return "spitzt die Ohren";
  if (phase === "COUNTDOWN") return "steht stramm";
  if (phase === "RANKING") {
    const score = details.results.at(-1)?.scores[position] ?? 0;
    return score === 1 ? "1 Punkt" : `${score} Punkte`;
  }
  const show = findShow(details, seenStep);
  const verdict = show?.result?.verdicts[position];
  return verdict ? verdictWords[verdict] : "wartet auf Zack";
}

/** Who has to wash now. */
export function tellNews(
  details: KresseSaysDetails,
  seenStep: number,
  names: readonly string[],
): string {
  const show = findShow(details, seenStep);
  if (!show?.result || show.resultAge > 3 * signSteps) return "";
  const { verdicts } = show.result;
  const list = new Intl.ListFormat("de");
  const namesOf = (isMeant: (verdict: Verdict) => boolean) =>
    list.format(
      verdicts.flatMap((verdict, position) =>
        isMeant(verdict) ? [names[position] ?? ""] : [],
      ),
    );
  const reason = isMeant(show) ? "" : "Kein Zack! ";
  if (verdicts.every(isMistake)) return `${reason}Kompost für alle.`;
  if (verdicts.some(isMistake)) {
    return `${reason}Kompost für ${namesOf(isMistake)}.`;
  }
  if (verdicts.includes("CALM")) return "Keiner zuckt. Kresse schmollt.";
  return `${namesOf((verdict) => verdict === "FIRST")}: am schnellsten.`;
}
