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
import type { KeyHelp, Minigame, ScenePlace, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { cleaverDemo } from "./demo.ts";
import { createFlatCleaver } from "./flat-picture.ts";
import { createHappeningFinder } from "./happenings.ts";
import { createCleaverSounds } from "./sounds.ts";

const leaderKeys: readonly KeyHelp[] = [
  { keys: "WASD oder Pfeile", meaning: "Das Beil verschieben" },
  { keys: "Leertaste oder J", meaning: "Zuschlagen" },
];
const runnerKeys: readonly KeyHelp[] = [
  { keys: "WASD oder Pfeile", meaning: "Zum Käse und zurück" },
];

export const cleaver: Minigame = {
  title: "Hackbeil",
  motto: "Wer trödelt, wird Beilage",
  goal: "Das Gemüse braucht genug Fähnchen, das Beil verhindert es",
  demo: cleaverDemo,
  explanation:
    "Der Rahmen auf dem Brett zeigt, wo das Beil trifft. Wird er rot, kommt es runter.",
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
      readScore: (position) =>
        board.isLeader(position)
          ? { value: board.details.hits }
          : { value: board.details.flags, goal: board.goal },
      findHappenings: createHappeningFinder(board),
      findTarget: (own, { pawns }) => findTarget(own, pawns, board),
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

/** To the flags and back again, or to whoever is worth a blow. */
function findTarget(
  own: number,
  pawns: readonly Pawn[],
  { plan, leaderCount }: Board,
): ScenePlace | undefined {
  const me = pawns[own];
  if (!me) return undefined;
  if (own >= leaderCount) {
    return [me.loot ? plan.homeX - 0.7 : plan.flagX + 0.7, 0, me.z];
  }
  const wayTo = ({ x }: Pawn) => Math.abs(x - me.x);
  const [prey] = pawns
    .slice(leaderCount)
    .filter((pawn) => !isSliced(pawn) && Math.abs(pawn.x) < plan.flagX)
    .toSorted((one, other) => wayTo(one) - wayTo(other));
  return prey && [prey.x, 0, prey.z];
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
    case "ANNOUNCED":
    case "FALLING":
      return "holt aus";
    case "DOWN":
      return "im Holz";
    default:
      return "lauert";
  }
}
