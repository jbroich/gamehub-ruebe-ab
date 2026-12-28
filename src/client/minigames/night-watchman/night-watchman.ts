import {
  createNightPawns,
  createNightWalk,
  isFleeing,
  nightWatchman as rules,
  type NightNews,
  type NightWatchmanDetails,
} from "../../../shared/minigames/night-watchman.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatNightWatchman } from "./flat-picture.ts";

export const nightWatchman: Minigame = {
  title: "Nachtwächter",
  motto: "Schleich voran, wenn er schläft. Erstarre, wenn er sich umdreht",
  explanation:
    "Hol Säcke aus der Kasse und bring sie zum Ausgang. Wen er im Licht zucken sieht, der lässt alles fallen und rennt zurück. Hinter Kisten sieht er nichts.",
  keys: [
    {
      keys: "WASD oder Pfeile",
      meaning: "Schleichen. Loslassen heißt erstarren",
    },
    {
      keys: "Leertaste",
      meaning: "Rennen, solange du drückst. Krach weckt ihn",
    },
    { keys: "Umschalt oder J", meaning: "Schubsen, am besten ins Licht" },
  ],
  verdicts: { winner: "Volle Säcke", others: "Leere Taschen" },

  // Nobody ever is.
  describeExit: () => "",

  start(details) {
    let known = details as NightWatchmanDetails;
    const readDetails = () => known;
    return {
      move: createNightWalk(readDetails),
      waitingPawns: createNightPawns(known.lanes),
      update(news) {
        known = news as NightWatchmanDetails;
      },
      readMeter: ({ step }) => ({
        value: formatTime(Math.max(0, rules.duration - step) / stepsPerSecond),
        caption: "bis Schichtende",
      }),
      describePawn: (position, moment) => describePawn(known, position, moment),
      tellNews: ({ seenStep }, names) => tellNews(known.news, seenStep, names),
      async loadScenery() {
        const { buildNightWatchmanScenery, fieldOfView } =
          await import("../../scene/night-watchman/night-watchman-scenery.ts");
        return { build: buildNightWatchmanScenery(readDetails), fieldOfView };
      },
      flatPicture: createFlatNightWatchman(readDetails),
    };
  },
};

function describePawn(
  { thieves }: NightWatchmanDetails,
  position: number,
  { phase, pawns, step, winners }: Moment,
): string {
  const thief = thieves[position];
  const pawn: Pawn | undefined = pawns[position];
  if (!thief || !pawn) return "";
  if (phase === "EXPLAINING") return "auf Socken";
  if (phase === "COUNTDOWN") return "hält die Luft an";
  const bags = countBags(thief.bags);
  if (phase === "RANKING") {
    return winners.includes(position) ? `${bags}, satt` : bags;
  }
  if (isFleeing(thief, pawn, step)) return "erwischt!";
  if (step <= (thief.restsUntil ?? 0)) return "schlottert";
  return thief.hasLoot ? `${bags} + 1` : bags;
}

function countBags(count: number): string {
  if (count === 0) return "kein Sack";
  return count === 1 ? "1 Sack" : `${count} Säcke`;
}

/** So long, news are news. */
const newsSteps = 1.7 * stepsPerSecond;

export function tellNews(
  news: readonly NightNews[],
  seenStep: number,
  names: readonly string[],
): string {
  const latest = news.findLast(({ step }) => step <= seenStep);
  if (!latest || seenStep - latest.step > newsSteps) return "";
  const name = names[latest.position] ?? "";
  if (latest.kind === "SAFE") return `${name} hat einen Sack draußen.`;
  return latest.hadLoot
    ? `Erwischt! ${name} lässt den Sack fallen.`
    : `Erwischt! ${name} macht die Fliege.`;
}

function formatTime(seconds: number): string {
  return `0:${String(Math.ceil(seconds)).padStart(2, "0")}`;
}
