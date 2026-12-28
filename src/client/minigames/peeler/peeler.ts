import {
  createPeelerMove,
  createPeelerPawns,
  findPeelerRound,
  findWorth,
  peeler as rules,
  type PeelerDetails,
  stepsOutside,
  sumGains,
} from "../../../shared/minigames/peeler.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatPeeler } from "./flat-picture.ts";
import { findOwnImpact } from "./impact.ts";
import { createPeelerSounds } from "./sounds.ts";

export const peeler: Minigame = {
  title: "Schälmaschine",
  motto: "Zieh die Finger weg, bevor die Klinge kommt",
  explanation:
    "Wer länger wartet, kriegt mehr, und wer als Letztes rauszieht, kriegt das Doppelte. Wer die Walze trifft, kriegt nichts, außer geschält.",
  keys: [
    { keys: "Leertaste", meaning: "Hand rausziehen. Zurück geht nicht" },
    { keys: "Zuckt sie?", meaning: "Blufft oft nur. Aber nicht immer" },
  ],
  verdicts: { winner: "Alles noch dran", others: "Dünnhäutig" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, figureCount) {
    let known = details as PeelerDetails;
    const readDetails = () => known;
    return {
      move: createPeelerMove(() => known.rounds),
      waitingPawns: createPeelerPawns(figureCount),
      update(news) {
        known = news as PeelerDetails;
      },
      readMeter: (moment) => readMeter(known, moment),
      describePawn: (position, moment) => describePawn(known, position, moment),
      tellNews: ({ seenStep }, names) => tellNews(known, seenStep, names),
      async loadScenery() {
        const { buildPeelerScenery, fieldOfView } =
          await import("../../scene/peeler/peeler-scenery.ts");
        return { build: buildPeelerScenery(readDetails), fieldOfView };
      },
      flatPicture: createFlatPeeler(readDetails),
      sounds: createPeelerSounds(readDetails),
    };
  },
};

/** What the round is worth, until the roller has decided it. */
function readMeter(
  { rounds, moves }: PeelerDetails,
  { seenStep }: Moment,
): { value: string; caption: string } {
  const round = findPeelerRound(rounds, seenStep) ?? rounds[0];
  const number = round ? rounds.indexOf(round) + 1 : 1;
  const impact = findOwnImpact(rounds, moves, seenStep);
  const until = Math.min(seenStep, impact, round?.endsAt ?? Infinity);
  return {
    value: `${round ? findWorth(round, until) : 0}`,
    caption: `Kohle, Runde ${number} von ${rules.roundCount}`,
  };
}

function describePawn(
  { rounds, results, figureCount }: PeelerDetails,
  position: number,
  { phase, pawns, seenStep, step }: Moment,
): string {
  if (phase === "EXPLAINING") return "zählt die Finger";
  if (phase === "COUNTDOWN") return "zählt noch mal";
  const round = findPeelerRound(rounds, seenStep);
  const pawn = pawns[position];
  if (!round || !pawn) return "";
  const isOver = round.endsAt !== undefined && seenStep >= round.endsAt;
  const number = rounds.indexOf(round);
  const known = results.slice(0, isOver ? number + 1 : number);
  const total = `${sumGains(known, figureCount)[position] ?? 0} Kohle`;
  if (phase === "RANKING") return total;
  const result = isOver ? results[number] : undefined;
  if (result?.peeled.includes(position)) return "geschält";
  if (result) {
    const gain = result.gains[position] ?? 0;
    return `${total} (+${gain})`;
  }
  const isRunning = step > round.from + rules.loading;
  if (!isRunning) return total;
  return stepsOutside(pawn) > 0 ? "ist raus" : "ist drin";
}

/** What the roller has left of the last round. */
export function tellNews(
  { rounds, results }: PeelerDetails,
  seenStep: number,
  names: readonly string[],
): string {
  const round = findPeelerRound(rounds, seenStep);
  if (!round || round.endsAt === undefined || seenStep < round.endsAt) {
    return "";
  }
  const result = results[rounds.indexOf(round)];
  if (!result) return "";
  const list = new Intl.ListFormat("de");
  const namesOf = (positions: readonly number[]) =>
    list.format(positions.map((position) => names[position] ?? ""));
  if (result.bravest.length === 0) return "Alle geschält. Sauber.";
  const double = `Das Doppelte für ${namesOf(result.bravest)}.`;
  if (result.peeled.length === 0) return double;
  const verb = result.peeled.length === 1 ? "ist" : "sind";
  return `${namesOf(result.peeled)} ${verb} geschält. ${double}`;
}
