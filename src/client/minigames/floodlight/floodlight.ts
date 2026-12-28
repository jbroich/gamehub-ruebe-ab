import {
  countGuards,
  countLights,
  createFloodlightMove,
  createFloodlightPawns,
  findGlare,
  findGoal,
  findSpots,
  floodlight as rules,
  type FloodlightDetails,
  type FloodlightNews,
  isGuard,
} from "../../../shared/minigames/floodlight.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatFloodlight } from "./flat-picture.ts";
import { createFloodlightSounds } from "./sounds.ts";

export const floodlight: Minigame = {
  title: "Flutlicht",
  motto: "Einer lenkt die Scheinwerfer, die anderen schleichen zur Beute",
  explanation:
    "Hinten stehen Trüffel, vorne wartet der Wagen. Wer zu lange im Licht steht, ist geblendet und los, was er trägt. Es gibt immer eine Lücke mehr als Lichter.",
  keys: [],
  verdicts: { winner: "Satt", others: "Riecht nur nach Trüffel" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, count) {
    let known = details as FloodlightDetails;
    const figureCount = known.figureCount ?? count;
    const goal = findGoal(figureCount);
    const positions = Array.from({ length: figureCount }, (_, at) => at);
    const guardCount = countGuards(figureCount);
    const own = countLights(figureCount) / guardCount;
    const teams: Team[] = [
      {
        name: "Wachdienst",
        task: `Lasst höchstens ${goal - 1} Kisten raus.`,
        keys: [
          { keys: "WASD oder Pfeile", meaning: "Ein Licht lenken" },
          {
            keys: "Leertaste",
            meaning: `Nächstes von ${own} Lichtern. Die anderen bleiben stehen`,
          },
        ],
        positions: positions.slice(0, guardCount),
      },
      {
        name: "Trüffelbande",
        task: `Klaut zusammen ${goal} Kisten.`,
        keys: [
          { keys: "WASD oder Pfeile", meaning: "Rennen, hin und zurück" },
          { keys: "Umschalt oder J", meaning: "Schubsen, wenn es eng wird" },
        ],
        positions: positions.slice(guardCount),
      },
    ];
    return {
      move: createFloodlightMove(figureCount),
      waitingPawns: createFloodlightPawns(figureCount),
      teams,
      update(news) {
        known = news as FloodlightDetails;
      },
      readMeter: ({ step }) => ({
        value: `${known.stolen} von ${goal}`,
        caption: `Kisten weg, noch ${secondsLeft(step)} s`,
      }),
      describePawn: (position, moment) => describePawn(known, position, moment),
      tellNews: ({ seenStep }, names) => tellNews(known.news, seenStep, names),
      async loadScenery() {
        const { buildFloodlightScenery, fieldOfView } =
          await import("../../scene/floodlight/floodlight-scenery.ts");
        return {
          build: buildFloodlightScenery(() => known),
          fieldOfView,
        };
      },
      flatPicture: createFlatFloodlight(() => known),
      sounds: createFloodlightSounds(() => known),
    };
  },
};

function secondsLeft(step: number): number {
  return Math.max(0, Math.ceil((rules.duration - step) / stepsPerSecond));
}

function describePawn(
  { figureCount, thieves }: FloodlightDetails,
  position: number,
  { phase, pawns, seenStep, winners }: Moment,
): string {
  const isWatching = isGuard(position, figureCount);
  if (phase === "RANKING") {
    if (winners.includes(position)) return isWatching ? "passt auf" : "satt";
    return isWatching ? "beurlaubt" : "leer aus";
  }
  if (isWatching) return phase === "PLAYING" ? "leuchtet" : "putzt Lampen";
  if (phase !== "PLAYING") return "reibt die Hände";
  const { hasLoot, blindedAt = -Infinity } = thieves[position] ?? {};
  const age = seenStep - blindedAt;
  if (age >= 0 && age < rules.dazedSteps) return "geblendet";
  const pawn = pawns[position];
  if (pawn && findGlare(pawn, findSpots(pawns, figureCount)) > 0) {
    return "im Licht!";
  }
  return hasLoot ? "hat Trüffel" : "schleicht";
}

/** For so long, everybody may laugh about it. */
const freshSteps = 1.2 * stepsPerSecond;

export function tellNews(
  news: readonly FloodlightNews[],
  seenStep: number,
  names: readonly string[],
): string {
  const latest = news.findLast(({ step }) => step <= seenStep);
  if (!latest || seenStep - latest.step > freshSteps) return "";
  const name = names[latest.position] ?? "";
  if (latest.kind === "SAFE") return `${name} hat eine Kiste im Wagen!`;
  return latest.hadLoot ? `${name} ist blind und die Kiste los.` : "";
}
