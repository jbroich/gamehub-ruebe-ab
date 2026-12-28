import {
  countPoints,
  createScalesMove,
  createScalesPawns,
  type Fault,
  findRound,
  findWeight,
  countHeld,
  countResting,
  riggedScales as rules,
  type RiggedScalesDetails,
} from "../../../shared/minigames/rigged-scales.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatScales } from "./flat-picture.ts";
import { createRiggedScalesSounds } from "./sounds.ts";

export const riggedScales: Minigame = {
  title: "Falsche Waage",
  motto: "Lass genau dann los, wenn das Gewicht stimmt",
  explanation:
    "Wer am nächsten dran ist, gewinnt die Runde. Der Zeiger hinkt hinterher, und an den Waagen ist jedes Mal was faul. Zu viel ist schlimmer als zu wenig.",
  keys: [
    { keys: "Leertaste", meaning: "Halten und füllen, dann loslassen" },
    { keys: "Stein", meaning: "Zeigt zu viel: 100 Gramm für jeden Punkt" },
    { keys: "Ballon", meaning: "Zeigt zu wenig: 100 Gramm für jeden Punkt" },
  ],
  verdicts: { winner: "Augenmaß", others: "Pi mal Daumen" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, figureCount) {
    let known = details as RiggedScalesDetails;
    const readDetails = () => known;
    return {
      move: createScalesMove(() => known.rounds),
      waitingPawns: createScalesPawns(figureCount),
      update(news) {
        known = news as RiggedScalesDetails;
      },
      readMeter({ step }) {
        const round = findRound(known.rounds, step) ?? known.rounds[0];
        const number = round ? known.rounds.indexOf(round) + 1 : 1;
        return {
          value: `${round?.target ?? 0} g`,
          caption: `Runde ${number} von ${rules.roundCount}`,
        };
      },
      describePawn: (position, moment) => describePawn(known, position, moment),
      tellNews: ({ seenStep }, names) => tellNews(known, seenStep, names),
      async loadScenery() {
        const { buildScalesScenery, fieldOfView } =
          await import("../../scene/rigged-scales/rigged-scales-scenery.ts");
        return { build: buildScalesScenery(readDetails), fieldOfView };
      },
      flatPicture: createFlatScales(readDetails),
      sounds: createRiggedScalesSounds(readDetails),
    };
  },
};

function describePawn(
  { rounds, results, figureCount }: RiggedScalesDetails,
  position: number,
  { phase, pawns, step, seenStep }: Moment,
): string {
  if (phase === "EXPLAINING") return "krempelt hoch";
  if (phase === "COUNTDOWN") return "zielt schon mal";
  const points = countPoints(results, figureCount)[position] ?? 0;
  if (phase === "RANKING") {
    return points === 1 ? "1 Runde" : `${points} Runden`;
  }
  const round = findRound(rounds, step);
  const pawn = pawns[position];
  if (!round || !pawn) return "";
  if (round.endsAt !== undefined && seenStep >= round.endsAt) {
    const weight = findWeight(pawn, round);
    if (weight === undefined) return "verkippt";
    const difference = weight - round.target;
    if (difference === 0) return "auf den Punkt";
    // The sign that belongs to numbers, not a hyphen.
    const sign = difference > 0 ? "+" : "\u2212";
    return `${sign}${Math.abs(difference)} g`;
  }
  if (countResting(pawn) > 0) return "hat losgelassen";
  return countHeld(pawn) > 0 ? "füllt" : "hält das Seil";
}

const faultNews: Readonly<Record<Fault["kind"], (grams: number) => string>> = {
  NONE: () => "Nur der Zeiger ist langsam. Noch.",
  STONE: (grams) => `Stein drunter: zeigt ${grams} Gramm zu viel.`,
  BALLOON: (grams) => `Ballon dran: zeigt ${grams} Gramm zu wenig.`,
  GUM: () => "Kaugummi im Zeiger. Er springt nur noch.",
};

/** What is wrong with the scales, and later who did not care. */
export function tellNews(
  { rounds, results }: RiggedScalesDetails,
  seenStep: number,
  names: readonly string[],
): string {
  const round = findRound(rounds, seenStep);
  if (!round) return "";
  const { fault, endsAt, from, target } = round;
  if (endsAt === undefined || seenStep < endsAt) {
    const isNew = seenStep < from + rules.announcement + 20;
    const grams = "grams" in fault ? fault.grams : 0;
    return isNew ? faultNews[fault.kind](grams) : "";
  }
  const result = results[rounds.indexOf(round)];
  if (!result) return "";
  const [winner] = result.winners;
  if (winner === undefined) return "Niemand. Und das nennt sich Großmarkt.";
  const list = new Intl.ListFormat("de").format(
    result.winners.map((position) => names[position] ?? ""),
  );
  if (result.winners.length > 1) return `${list} liegen gleich gut.`;
  const difference = Math.abs((result.weights[winner] ?? 0) - target);
  return difference === 0
    ? `${list} trifft aufs Gramm.`
    : `${list} liegt nur ${difference} Gramm daneben.`;
}
