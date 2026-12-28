import {
  countWater,
  createPlumbers,
  findCellar,
  findTurn,
  loadOf,
  moveInCellar,
  pipeBurst as rules,
  type PipeBurstDetails,
  placeAtPipe,
  readStruggle,
  readSwing,
  sideOf,
} from "../../../shared/minigames/pipe-burst.ts";
import { unpackKeys } from "../../../shared/vehicle.ts";
import type { Happening, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { demo } from "./demo.ts";
import { createFlatPipeBurst } from "./flat-picture.ts";
import { createPipeBurstSounds } from "./sounds.ts";

/** What this page knows of the round so far. */
export interface WaterPlan {
  details: PipeBurstDetails;
}

const teamNames = ["Team Hell", "Team Dunkel"] as const;

export const pipeBurst: Minigame = {
  title: "Rohrbruch",
  motto: "Dreht das Rohr über euren Tank",
  goal: "Rammt das Rohr über euren Tank. Der erste volle gewinnt.",
  demo,
  explanation: "Mit Anlauf rummst es mehr als mit Drücken.",
  keys: [{ keys: "WASD oder Pfeile", meaning: "Laufen und rammen" }],
  verdicts: { winner: "Tank voll", others: "Nur geduscht" },

  /** Water does not kill vegetables, on the contrary. */
  describeExit: () => "",

  start(details, figureCount) {
    const plan: WaterPlan = { details: details as PipeBurstDetails };
    let own = -1;
    const findHappenings = watchStruggles((position) => position === own);
    const waterOf = (position: number, step: number) =>
      countWater(plan.details, sideOf(position, figureCount), step);
    return {
      move: (pawns, inputs, step) =>
        moveInCellar(pawns, inputs, step, plan.details),
      // Both sides push the same pipe, so everybody has to be seen at the same
      // moment as the pipe.
      guessInput: ({ ride }) => unpackKeys(ride?.marks[0] ?? 4),
      waitingPawns: createPlumbers(figureCount),
      join: (position) => {
        own = position;
      },
      update: (news) => {
        plan.details = news as PipeBurstDetails;
      },
      readMeter: ({ step }) => {
        const { state, count } = findTurn(plan.details, step);
        const load = loadOf(state === "GUSHING" ? count - 1 : count);
        return { value: `+${load}`, caption: "steckt im Rohr" };
      },
      teams: createTeams(figureCount),
      readScore: (position, { step }) => ({
        value: waterOf(position, step),
        goal: rules.fullTank,
      }),
      findHappenings,
      findTarget: (position, { pawns, step }) => {
        const pawn = pawns[position];
        const isFree = findTurn(plan.details, step).state === "FREE";
        if (!pawn || !isFree || readStruggle(pawn).isPushing) return undefined;
        const { x, z } = placeAtPipe(
          readSwing(pawns),
          0.85,
          sideOf(position, figureCount),
          findCellar(figureCount),
        );
        return [x, 0, z];
      },
      describePawn: (position, moment) =>
        describePawn(position, moment, plan.details),
      tellNews: ({ step, phase }) =>
        phase === "PLAYING" ? tellLoad(plan.details, step) : "",
      async loadScenery() {
        const { buildPipeBurstScenery, fieldOfView } =
          await import("../../scene/pipe-burst/pipe-burst-scenery.ts");
        return { build: buildPipeBurstScenery(plan), fieldOfView };
      },
      flatPicture: createFlatPipeBurst(plan, figureCount),
      sounds: createPipeBurstSounds(() => plan.details),
    };
  },
};

function createTeams(figureCount: number): Team[] {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const half = figureCount / 2;
  return [
    {
      name: teamNames[0],
      task: "Schiebt nach rechts. Der helle Tank gehört euch.",
      keys: [],
      positions: everybody.slice(0, half),
    },
    {
      name: teamNames[1],
      task: "Schiebt nach links. Der dunkle Tank gehört euch.",
      keys: [],
      positions: everybody.slice(half),
    },
  ];
}

/** Whoever is hit twice within so many steps only hears about it once. */
const shortestPause = 9;

/**
 * Tells every ram that threw somebody back, and every shower. With six figures,
 * that happens all the time, so only the own ones come with a word.
 */
function watchStruggles(isOwn: (position: number) => boolean) {
  const toldAt = new Map<number, number>();
  return ({ pawns, step, phase }: Moment, before: Moment): Happening[] => {
    if (phase !== "PLAYING") return [];
    return pawns.flatMap((pawn, position): Happening[] => {
      const now = readStruggle(pawn);
      const past = readStruggle(before.pawns[position] ?? pawn);
      const isWashed = now.washSteps > past.washSteps;
      const isKnocked = now.knockSteps > past.knockSteps;
      if (!isWashed && !isKnocked) return [];
      if (step - (toldAt.get(position) ?? -Infinity) < shortestPause) return [];
      toldAt.set(position, step);
      if (!isOwn(position)) return [{ kind: "HIT", position }];
      const text = isWashed ? "Platsch!" : "Rums!";
      return [{ kind: "HIT", position, text }];
    });
  };
}

function describePawn(
  position: number,
  { phase, pawns, winners, step }: Moment,
  details: PipeBurstDetails,
): string {
  const pawn = pawns[position];
  if (!pawn) return "";
  if (phase === "EXPLAINING") return "noch trocken";
  if (phase === "COUNTDOWN") return "krempelt hoch";
  if (phase === "RANKING") {
    return winners.includes(position) ? "gut gewässert" : "klatschnass";
  }
  const { washSteps, isPushing, ramSteps, runUp } = readStruggle(pawn);
  if (washSteps > 0) return "wird geduscht";
  if (pawn.staggerSteps > 0) return "fliegt zurück";
  if (ramSteps > 0) return "rammt";
  if (isPushing) return "drückt";
  if (runUp > 2) return "nimmt Anlauf";
  const { state } = findTurn(details, step);
  return state === "FREE" ? "holt aus" : "wartet";
}

/** Who got the last load, and how much more is in the next one. */
function tellLoad(details: PipeBurstDetails, step: number): string {
  const { state, count, side } = findTurn(details, step);
  const load = loadOf(count - 1);
  if (state === "GUSHING") {
    return `${teamNames[side > 0 ? 0 : 1]} kriegt ${load}.`;
  }
  const isMore = count > 0 && loadOf(count) > load;
  return state === "RETURNING" && isMore
    ? `Mehr Druck! Jetzt geht’s um ${loadOf(count)}.`
    : "";
}
