import {
  createPlumbers,
  findSpout,
  isWashed,
  moveInCellar,
  pipeBurst as rules,
  type PipeBurstDetails,
  readNetwork,
  readPushed,
} from "../../../shared/minigames/pipe-burst.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { unpackKeys } from "../../../shared/vehicle.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatPipeBurst } from "./flat-picture.ts";
import { createPipeBurstSounds } from "./sounds.ts";

/** Water that this page knows of, up to the next pipe. */
export interface WaterPlan {
  details: PipeBurstDetails;
}

export const pipeBurst: Minigame = {
  title: "Rohrbruch",
  motto: "Dreht die Rohre so, dass das Wasser in euren Tank läuft",
  explanation:
    "Stemm dich gegen ein Rohr und schieb es auf eure Seite. Ganz vorn hast du den längeren Hebel, aber da spritzt es. Beide Tanks sind undicht, also zählt vor allem der Schluss.",
  keys: [
    {
      keys: "WASD oder Pfeile",
      meaning: "Laufen. Gegen ein Rohr heißt schieben",
    },
    { keys: "Leertaste", meaning: "Springen. So kommst du über die Rohre" },
    { keys: "Umschalt oder J", meaning: "Schubsen. Gern vor den Strahl" },
  ],
  verdicts: { winner: "Tank voll", others: "Auf dem Trockenen" },

  /** Water does not kill vegetables, on the contrary. */
  describeExit: () => "",

  start(details, figureCount) {
    const plan: WaterPlan = { details: details as PipeBurstDetails };
    return {
      move: (pawns, inputs, step) =>
        moveInCellar(pawns, inputs, step, plan.details),
      // Both sides push the same pipe, so everybody has to be seen at the same
      // moment as the pipe.
      guessInput: ({ ride }) => unpackKeys(ride?.marks[0] ?? 4),
      waitingPawns: createPlumbers(figureCount),
      update: (news) => {
        plan.details = news as PipeBurstDetails;
      },
      readMeter: ({ step, pawns }) => {
        const left = rules.seconds - step / stepsPerSecond;
        const [first, second] = readNetwork(pawns).tanks.map(Math.round);
        return {
          value: formatTime(Math.max(0, Math.ceil(left))),
          caption: `Tanks ${first} : ${second}`,
        };
      },
      teams: createTeams(figureCount),
      describePawn,
      tellNews: ({ step, phase }) =>
        phase === "PLAYING" ? tellWater(plan.details, step) : "",
      async loadScenery() {
        const { buildPipeBurstScenery, fieldOfView } =
          await import("../../scene/pipe-burst/pipe-burst-scenery.ts");
        return { build: buildPipeBurstScenery(plan), fieldOfView };
      },
      flatPicture: createFlatPipeBurst(plan),
      sounds: createPipeBurstSounds(() => plan.details),
    };
  },
};

function createTeams(figureCount: number): Team[] {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const half = figureCount / 2;
  return [
    {
      name: "Team Links",
      task: "Rohre nach links, da steht euer Tank.",
      keys: [],
      positions: everybody.slice(0, half),
    },
    {
      name: "Team Rechts",
      task: "Rohre nach rechts, da steht euer Tank.",
      keys: [],
      positions: everybody.slice(half),
    },
  ];
}

function describePawn(
  position: number,
  { phase, pawns, winners }: Moment,
): string {
  const pawn = pawns[position];
  if (!pawn) return "";
  if (phase === "EXPLAINING") return "noch trocken";
  if (phase === "COUNTDOWN") return "krempelt hoch";
  if (phase === "RANKING") {
    return winners.includes(position) ? "gut gewässert" : "verdurstet";
  }
  if (isWashed(pawn)) return "wird geduscht";
  if (pawn.staggerSteps > 0) return "wird geschubst";
  if (readPushed(pawn) !== undefined) return "schiebt";
  return pawn.y > 0 ? "im Sprung" : "unterwegs";
}

const directions = ["links", "in der Mitte", "rechts"];
/** So long, a message stays. In seconds. */
const messageSeconds = 1.6;

/** Whoever knows first where the water goes next is there first. */
function tellWater(details: PipeBurstDetails, step: number): string {
  const seconds = step / stepsPerSecond;
  const { pipe, next } = findSpout(details, step);
  const last = findSpout(details, step - messageSeconds * stepsPerSecond);
  const isMoving = pipe === undefined && next !== undefined;
  if (isMoving && seconds > rules.startsAt) {
    return `Das Wasser kommt gleich ${directions[next] ?? ""}.`;
  }
  // A page is a bit ahead of the server, so for a moment it does not know what
  // comes next. That does not mean that nothing comes.
  const isLastTurn =
    details.stops.length === rules.stopCount &&
    next === undefined &&
    last.next !== undefined;
  return isLastTurn ? "Letztes Wasser. Jetzt zählt’s." : "";
}
