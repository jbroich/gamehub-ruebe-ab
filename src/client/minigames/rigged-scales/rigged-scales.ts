import {
  countHeld,
  countPoints,
  createScalesMove,
  createScalesPawns,
  findRound,
  findWeight,
  isRevealed,
  readPointer,
  riggedScales as rules,
  type RiggedScalesDetails,
} from "../../../shared/minigames/rigged-scales.ts";
import { scaleX, scaleZ, plateY } from "../../scene/rigged-scales/measures.ts";
import type { Happening, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { riggedScalesDemo } from "./demo.ts";
import { createFlatScales } from "./flat-picture.ts";
import { createScalesOverlay } from "./ScalesOverlay.tsx";
import { createRiggedScalesSounds } from "./sounds.ts";
import { describeError, describeTag, formatGrams, readRound } from "./words.ts";

export const riggedScales: Minigame = {
  title: "Falsche Waage",
  motto: "Stopp an der grünen Fahne!",
  goal: "Triff das gesuchte Gewicht genauer als alle anderen.",
  demo: riggedScalesDemo,
  explanation:
    "Hängt ein Stein dran, zeigt die Waage zu viel: Lass erst später los. Zieht ein Ballon sie hoch, zeigt sie zu wenig: Lass schon früher los.",
  keys: [{ keys: "Leertaste halten", meaning: "Füllen" }],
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
        const round = readRound(known, step);
        const number = round ? known.rounds.indexOf(round) + 1 : 1;
        return {
          value: `${number}/${rules.roundCount}`,
          caption: number === rules.roundCount ? "Letzte Runde" : "Runde",
        };
      },
      readScore: (position, { seenStep }) => ({
        value: countKnownPoints(known, seenStep)[position] ?? 0,
      }),
      findHappenings: (moment, before) => findHappenings(known, moment, before),
      findTarget: (own, moment) => findTarget(known, own, moment),
      describePawn: (position, moment) => describePawn(known, position, moment),
      describeTag: (position, moment) => describeTag(known, position, moment),
      async loadScenery() {
        const { buildScalesScenery, fieldOfView } =
          await import("../../scene/rigged-scales/rigged-scales-scenery.ts");
        return { build: buildScalesScenery(readDetails), fieldOfView };
      },
      flatPicture: createFlatScales(readDetails),
      sounds: createRiggedScalesSounds(readDetails),
      Overlay: createScalesOverlay(readDetails),
    };
  },
};

/** Without the round that nobody has seen the end of yet. */
function countKnownPoints(
  { rounds, results, figureCount }: RiggedScalesDetails,
  seenStep: number,
): number[] {
  const known = results.filter((_, number) => {
    const round = rounds[number];
    return round !== undefined && isRevealed(round, seenStep);
  });
  return countPoints(known, figureCount);
}

function findHappenings(
  { rounds, results }: RiggedScalesDetails,
  { pawns, seenStep, step }: Moment,
  { pawns: pawnsBefore, seenStep: seenBefore }: Moment,
): Happening[] {
  const happenings: Happening[] = [];
  const round = findRound(rounds, step);
  pawns.forEach((pawn, position) => {
    const before = pawnsBefore[position];
    if (!round || !before) return;
    const isNew = countHeld(pawn) > countHeld(before);
    const hasTipped = findWeight(pawn, round) === undefined;
    if (isNew && hasTipped && findWeight(before, round) !== undefined) {
      happenings.push({ kind: "HIT", position, text: "Verkippt!" });
    }
  });
  const told = rounds.findIndex(
    ({ endsAt = Infinity }) => seenBefore < endsAt && endsAt <= seenStep,
  );
  for (const position of results[told]?.winners ?? []) {
    happenings.push({ kind: "BRING", position });
  }
  return happenings;
}

/** To the own scale, until somebody has found out what it is for. */
function findTarget(
  { rounds }: RiggedScalesDetails,
  own: number,
  { pawns, step }: Moment,
): ScenePlace | undefined {
  const pawn = pawns[own];
  const isFirst = rounds.length < 2 && rounds[0]?.endsAt === undefined;
  const isEarly = step < rules.announcement + 60;
  if (!pawn || !isFirst || !isEarly || countHeld(pawn) > 0) return undefined;
  return [pawn.x + scaleX, plateY + 0.3, scaleZ];
}

function describePawn(
  details: RiggedScalesDetails,
  position: number,
  { phase, pawns, step, seenStep }: Moment,
): string {
  if (phase === "EXPLAINING") return "krempelt hoch";
  if (phase === "COUNTDOWN") return "zielt schon mal";
  if (phase === "RANKING") {
    const { results, figureCount } = details;
    const points = countPoints(results, figureCount)[position] ?? 0;
    return points === 1 ? "1 Runde" : `${points} Runden`;
  }
  const round = readRound(details, step);
  const pawn = pawns[position];
  if (!round || !pawn) return "";
  if (isRevealed(round, seenStep)) {
    return describeError(findWeight(pawn, round), round.target);
  }
  if (countHeld(pawn) === 0) return "hält das Seil";
  if (findWeight(pawn, round) === undefined) return "verkippt";
  return formatGrams(readPointer(pawn, round));
}
