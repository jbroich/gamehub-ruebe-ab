import {
  countGuards,
  createFloodlightMove,
  createFloodlightPawns,
  findYard,
  floodlight as rules,
  type FloodlightDetails,
  guessInput,
  isDazed,
  isGuard,
  readThief,
} from "../../../shared/minigames/floodlight.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Happening, Minigame, ScenePlace, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { floodlightDemo } from "./demo.ts";
import { createFlatFloodlight } from "./flat-picture.ts";
import { createFloodlightSounds } from "./sounds.ts";

export const floodlight: Minigame = {
  title: "Flutlicht",
  motto: "Einer lenkt den Scheinwerfer, die anderen schleichen zur Beute",
  goal: "Diebe holen Kisten. Die Wache fängt sie im Licht.",
  demo: floodlightDemo,
  explanation:
    "Wer zu lange im Licht steht, ist erwischt und die Kiste los. Wer zuerst genug hat, gewinnt.",
  keys: [],
  verdicts: { winner: "Satt", others: "Riecht nur nach Trüffel" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, count) {
    let known = details as FloodlightDetails;
    const figureCount = known.figureCount ?? count;
    const { goals } = findYard(figureCount);
    const positions = Array.from({ length: figureCount }, (_, at) => at);
    const guardCount = countGuards(figureCount);
    const teams: Team[] = [
      {
        name: "Wachdienst",
        task: `Erwischt ${goals.caught} Mal einen Dieb.`,
        keys: [{ keys: "WASD oder Pfeile", meaning: "Licht lenken" }],
        positions: positions.slice(0, guardCount),
      },
      {
        name: "Trüffelbande",
        task: `Klaut zusammen ${goals.stolen} Kisten.`,
        keys: [{ keys: "WASD oder Pfeile", meaning: "Rennen" }],
        positions: positions.slice(guardCount),
      },
    ];
    return {
      move: createFloodlightMove(figureCount),
      guessInput,
      waitingPawns: createFloodlightPawns(figureCount),
      teams,
      update(news) {
        known = news as FloodlightDetails;
      },
      readMeter: ({ step }) => ({
        value: `${secondsLeft(step)} s`,
        caption: "bis Schichtende",
      }),
      readScore: (position) =>
        isGuard(position, figureCount)
          ? { value: known.caught, goal: goals.caught }
          : { value: known.stolen, goal: goals.stolen },
      findHappenings: (moment, before) =>
        findHappenings(moment, before, figureCount),
      findTarget: (own, moment) => findTarget(own, moment, figureCount),
      describePawn: (position, moment) =>
        describePawn(position, moment, figureCount),
      async loadScenery() {
        const { buildFloodlightScenery, fieldOfView } =
          await import("../../scene/floodlight/floodlight-scenery.ts");
        return { build: buildFloodlightScenery(() => known), fieldOfView };
      },
      flatPicture: createFlatFloodlight(() => known),
      sounds: createFloodlightSounds(),
    };
  },
};

function secondsLeft(step: number): number {
  return Math.max(0, Math.ceil((rules.duration - step) / stepsPerSecond));
}

function describePawn(
  position: number,
  { phase, pawns, winners }: Moment,
  figureCount: number,
): string {
  const isWatching = isGuard(position, figureCount);
  if (phase === "RANKING") {
    if (winners.includes(position)) return isWatching ? "passt auf" : "satt";
    return isWatching ? "beurlaubt" : "leer aus";
  }
  if (isWatching) return phase === "PLAYING" ? "leuchtet" : "putzt die Lampe";
  const pawn = pawns[position];
  if (phase !== "PLAYING" || !pawn) return "reibt die Hände";
  const thief = readThief(pawn);
  if (isDazed(thief)) return "erwischt";
  if (thief.litSteps > 0) return "im Licht!";
  if (thief.liftSteps > 0) return "hebt an";
  return thief.hasLoot ? "hat eine Kiste" : "schleicht";
}

/** Everything that changes for a thief, and whose light it was. */
function findHappenings(
  { pawns }: Moment,
  { pawns: before }: Moment,
  figureCount: number,
): Happening[] {
  return pawns.flatMap((pawn, position): Happening[] => {
    const old = before[position];
    if (!old || isGuard(position, figureCount)) return [];
    const [now, was] = [readThief(pawn), readThief(old)];
    if (now.caughtSteps > 0 && was.caughtSteps === 0) {
      return [{ kind: "HIT", position, text: "Erwischt!" }];
    }
    if (now.hasLoot && !was.hasLoot) return [{ kind: "TAKE", position }];
    if (was.hasLoot && !now.hasLoot) return [{ kind: "BRING", position }];
    // Half of the time in the light is over.
    const half = rules.catchSteps / 2;
    if (now.litSteps >= half && was.litSteps < half) {
      return [{ kind: "WARN", position }];
    }
    return [];
  });
}

/** To the closest pile, and from there to the street. */
function findTarget(
  own: number,
  { pawns }: Moment,
  figureCount: number,
): ScenePlace | undefined {
  const pawn = pawns[own];
  if (!pawn) return undefined;
  const { piles, safeZ } = findYard(figureCount);
  if (isGuard(own, figureCount)) return undefined;
  if (readThief(pawn).hasLoot) return [pawn.x, 0, safeZ + 0.4];
  const [pile] = piles.toSorted(
    (one, other) => Math.abs(one.x - pawn.x) - Math.abs(other.x - pawn.x),
  );
  return pile && [pile.x, 0, pile.z];
}
