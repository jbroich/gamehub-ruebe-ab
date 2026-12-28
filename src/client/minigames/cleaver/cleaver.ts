import {
  Board,
  cleaver as rules,
  type CleaverDetails,
  createCleaverPawns,
  isSliced,
  lastStep,
  readState,
} from "../../../shared/minigames/cleaver.ts";
import {
  type Input,
  type Pawn,
  stepsPerSecond,
  walkSpeed,
} from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { KeyHelp, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatCleaver } from "./flat-picture.ts";
import { createCleaverSounds } from "./sounds.ts";

const leaderKeys: readonly KeyHelp[] = [
  { keys: "WASD oder Pfeile", meaning: "Das Beil über das Brett fahren" },
  {
    keys: "Leertaste oder J",
    meaning: "Zuschlagen, aber alle sehen es kommen",
  },
  { keys: "Links, rechts, links", meaning: "Rütteln, wenn es feststeckt" },
];
const runnerKeys: readonly KeyHelp[] = [
  { keys: "WASD oder Pfeile", meaning: "Rüber zum Käse und wieder zurück" },
  { keys: "Leertaste", meaning: "Springen, wenn das Brett bebt" },
  { keys: "Umschalt oder J", meaning: "Kollegen aus dem Weg schubsen" },
];

export const cleaver: Minigame = {
  title: "Hackbeil",
  motto: "Wer trödelt, wird Beilage",
  explanation:
    "Jeder Hieb hinterlässt eine Kerbe. Zweimal in dieselbe Kerbe, und das Beil steckt fest.",
  keys: [],
  verdicts: { winner: "Gut abgeschnitten", others: "Kleingehackt" },

  // Whoever is sliced comes back in one piece.
  describeExit: () => "",

  start(details, figureCount) {
    const board = new Board(figureCount);
    board.details = details as CleaverDetails;
    return {
      move: board.move,
      // A blow has to hit where everybody sees it, so nobody is in the past.
      guessInput,
      waitingPawns: createCleaverPawns(figureCount),
      update(news) {
        board.details = news as CleaverDetails;
      },
      readMeter: ({ step }) => ({
        value: formatTime(
          Math.ceil(Math.max(0, lastStep - step) / stepsPerSecond),
        ),
        caption: describeLeft(board.goal - board.details.flags),
      }),
      teams: createTeams(board, figureCount),
      describePawn: (position, moment) => describePawn(position, moment, board),
      async loadScenery() {
        const { buildCleaverScenery, fieldOfView } =
          await import("../../scene/cleaver/cleaver-scenery.ts");
        return { build: buildCleaverScenery(board), fieldOfView };
      },
      flatPicture: createFlatCleaver(board),
      sounds: createCleaverSounds(board),
    };
  },
};

/** Most likely, everybody goes on in the same direction. */
function guessInput(pawn: Pawn): Input {
  const { velocityX, velocityZ, staggerSteps } = pawn;
  const pace = pawn.ride ? walkSpeed * rules.pace : walkSpeed;
  const isInControl = staggerSteps === 0;
  return {
    x: isInControl ? velocityX / pace : 0,
    z: isInControl ? velocityZ / pace : 0,
    jump: false,
    shove: false,
  };
}

function describeLeft(count: number): string {
  if (count <= 0) return "alle drüben";
  return count === 1 ? "noch 1 Fähnchen" : `noch ${count} Fähnchen`;
}

function createTeams(board: Board, figureCount: number): Team[] {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const { leaderCount, goal } = board;
  const isAlone = leaderCount === 1;
  return [
    {
      name: isAlone ? "Hackbeil" : "Hackbeile",
      task: isAlone
        ? "Hack klein, was rüberrennt, bis die Zeit um ist."
        : "Hackt klein, was rüberrennt, bis die Zeit um ist.",
      keys: leaderKeys,
      positions: everybody.slice(0, leaderCount),
    },
    {
      name: "Suppengrün",
      task: `Holt ${goal} Fähnchen vom Käse auf das Handtuch.`,
      keys: runnerKeys,
      positions: everybody.slice(leaderCount),
    },
  ];
}

function describePawn(
  position: number,
  { phase, pawns, winners }: Moment,
  board: Board,
): string {
  const pawn = pawns[position];
  if (!pawn) return "";
  const isLeader = board.isLeader(position);
  if (phase === "EXPLAINING") return isLeader ? "wetzt schon" : "schwitzt";
  if (phase === "RANKING") {
    if (winners.includes(position))
      return isLeader ? "guten Appetit" : "noch ganz";
    return isLeader ? "stumpf" : "in der Suppe";
  }
  if (isLeader) return describeLeader(pawn);
  if (isSliced(pawn)) return "in Scheiben";
  if (pawn.staggerSteps > 0) return "stolpert";
  return pawn.loot ? "mit Fähnchen" : "rennt rüber";
}

function describeLeader(pawn: Pawn): string {
  switch (readState(pawn)) {
    case "STUCK":
      return "steckt fest";
    case "ANNOUNCED":
    case "FALLING":
      return "holt aus";
    case "DOWN":
      return "im Holz";
    default:
      return "lauert";
  }
}
