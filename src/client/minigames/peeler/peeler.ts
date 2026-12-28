import {
  createPeelerMove,
  createPeelerPawns,
  findPeelerRound,
  findWorth,
  peeler as rules,
  type PeelerDetails,
  type PeelerResult,
  stepsOutside,
  sumGains,
} from "../../../shared/minigames/peeler.ts";
import { handX, handZ, tableY } from "../../scene/peeler/measures.ts";
import type { Happening, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { peelerDemo } from "./demo.ts";
import { createFlatPeeler } from "./flat-picture.ts";
import { findOwnImpact } from "./impact.ts";
import { createPeelerSounds } from "./sounds.ts";

export const peeler: Minigame = {
  title: "Schälmaschine",
  motto: "Zieh die Finger weg, bevor die Klinge kommt",
  goal: "Zieh so spät raus wie möglich, aber vor der Walze.",
  demo: peelerDemo,
  explanation:
    "Je länger deine Hand drin bleibt, desto mehr Kohle, und der Letzte kriegt das Doppelte. Rattert die Walze, schlägt sie gleich zu, oder sie blufft.",
  keys: [{ keys: "Leertaste", meaning: "Hand rausziehen" }],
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
      readScore(position, { seenStep }) {
        const gains = sumGains(findKnownResults(known, seenStep), figureCount);
        const value = gains[position] ?? 0;
        return { value, text: `${value} Kohle` };
      },
      findHappenings: (moment, before) => findHappenings(known, moment, before),
      findTarget: (own, { pawns, step }) => {
        const pawn = pawns[own];
        const isLearning = known.rounds.length < 2 && step < rules.loading + 45;
        return pawn && isLearning && stepsOutside(pawn) === 0
          ? [pawn.x + handX, tableY + 0.25, handZ]
          : undefined;
      },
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

/** Of all rounds that everybody has seen the end of. */
function findKnownResults(
  { rounds, results }: PeelerDetails,
  seenStep: number,
): readonly PeelerResult[] {
  return results.filter((_, number) => {
    const { endsAt = Infinity } = rounds[number] ?? {};
    return seenStep >= endsAt;
  });
}

/** Everything that happens to a hand. */
function findHappenings(
  { rounds, moves, results }: PeelerDetails,
  { pawns, seenStep }: Moment,
  { pawns: pawnsBefore, seenStep: seenBefore }: Moment,
): Happening[] {
  const happenings: Happening[] = [];
  const isNew = (step: number) => step > seenBefore && step <= seenStep;
  const impact = findOwnImpact(rounds, moves, seenStep);
  const alarm = moves.findLast(({ isAlarm }) => isAlarm);
  pawns.forEach((pawn, position) => {
    const before = pawnsBefore[position];
    if (!before) return;
    const isInside = stepsOutside(pawn) === 0;
    if (!isInside && stepsOutside(before) === 0) {
      happenings.push({ kind: "TAKE", position });
    }
    if (!isInside) return;
    if (alarm && isNew(alarm.step)) happenings.push({ kind: "WARN", position });
    if (isNew(impact)) {
      happenings.push({ kind: "HIT", position, text: "Geschält!" });
    }
  });
  const number = rounds.findIndex(({ endsAt = Infinity }) => isNew(endsAt));
  results[number]?.gains.forEach((gain, position) => {
    if (gain === 0) return;
    const isDouble = results[number]?.bravest.includes(position);
    happenings.push({
      kind: "BRING",
      position,
      ...(isDouble && { text: "Doppelt!" }),
    });
  });
  return happenings;
}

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
