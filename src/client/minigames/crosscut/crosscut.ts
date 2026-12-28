import {
  type Crew,
  createCrosscutPawns,
  crosscut as rules,
  type CrosscutDetails,
  findCrew,
  findTurn,
  guessInput,
  isTurning,
  moveAtSaw,
  readJump,
  readSaw,
  type Saw,
  teamOf,
} from "../../../shared/minigames/crosscut.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import type { Meter, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatCrosscut } from "./flat-picture.ts";
import { createCrosscutSounds } from "./sounds.ts";

const teamNames = ["Team Ritsch", "Team Ratsch"] as const;

export const crosscut: Minigame = {
  title: "Baumsäge",
  motto: "Zieht abwechselnd und zersägt den Riesenkürbis zuerst",
  explanation:
    "Hol die Säge zu dir und lass los, dann ist der andere dran. Wer sauber übergibt, sägt schneller. Zieht ihr beide, verbiegt sie sich und klemmt.",
  keys: [
    { keys: "Leertaste", meaning: "Halten und ziehen, bis die Säge da ist" },
    { keys: "Gelber Griff", meaning: "Du bist dran. Bei Rot loslassen!" },
  ],
  verdicts: { winner: "Glatt durch", others: "Steckt noch fest" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, count) {
    const { figureCount } = (details as CrosscutDetails | undefined) ?? {
      figureCount: count,
    };
    const crews = [0, 1].map((team) => findCrew(team, figureCount));
    const teams = teamNames.map((name, team): Team => ({
      name,
      task: `Euer Kürbis steht ${team === 0 ? "links" : "rechts"}.`,
      keys:
        crews[team]?.top === undefined
          ? []
          : [
              {
                keys: "Oben drauf",
                meaning: "Auf den Keil springen, wenn die Säge wendet",
              },
            ],
      positions: Array.from({ length: figureCount }, (_, at) => at).filter(
        (position) => teamOf(position, figureCount) === team,
      ),
    }));
    return {
      move: moveAtSaw,
      guessInput,
      waitingPawns: createCrosscutPawns(figureCount),
      teams,
      update() {},
      readMeter: ({ pawns }) =>
        readMeter(crews.map((crew) => toPercent(readSaw(pawns, crew)))),
      describePawn: (position, moment) =>
        describePawn(crews, position, figureCount, moment),
      tellNews: (moment) => tellNews(crews, moment),
      async loadScenery() {
        const { buildCrosscutScenery, fieldOfView } =
          await import("../../scene/crosscut/crosscut-scenery.ts");
        return { build: buildCrosscutScenery, fieldOfView };
      },
      flatPicture: createFlatCrosscut(crews),
      sounds: createCrosscutSounds(crews),
    };
  },
};

/** Never 100 before it really is, or nobody would understand the end. */
function toPercent({ depth }: Saw): number {
  return Math.floor(depth * 100 + 0.001);
}

/** Only the leading team, because two numbers next to each other are a clock. */
function readMeter([left = 0, right = 0]: readonly number[]): Meter {
  const value = `${Math.max(left, right)} %`;
  if (left === right) return { value, caption: "Gleichstand" };
  return { value, caption: `${teamNames[left > right ? 0 : 1]} führt` };
}

function describePawn(
  crews: readonly Crew[],
  position: number,
  figureCount: number,
  { phase, pawns, winners }: Moment,
): string {
  if (phase === "EXPLAINING") return "spuckt in die Hände";
  if (phase === "COUNTDOWN") return "hält sich fest";
  if (phase === "RANKING") {
    return winners.includes(position) ? "hat gesägt" : "sägt noch";
  }
  const crew = crews[teamOf(position, figureCount)];
  const pawn = pawns[position];
  if (!crew || !pawn) return "";
  const saw = readSaw(pawns, crew);
  return position === crew.top
    ? describeTop(saw, pawn)
    : describeSawyer(saw, position === crew.left);
}

function describeTop(saw: Saw, pawn: Pawn): string {
  if (readJump(pawn) > 0) return "springt";
  if (saw.pinch < 0.3) return "steht oben";
  return isTurning(saw) ? "jetzt springen" : "Schnitt klemmt";
}

function describeSawyer(saw: Saw, isLeft: boolean): string {
  if (saw.jamSteps > 0) return "Säge klemmt";
  if (saw.isFight) return "zieht dagegen";
  if ((findTurn(saw) === "LEFT") !== isLeft) return "lässt los";
  return saw.speed === 0 ? "ist dran" : "zieht";
}

/** For so long, everybody may laugh about it. */
const newsSteps = 1.1 * stepsPerSecond;

/** Who has just made a mistake, or who is so good that it hurts. */
export function tellNews(
  crews: readonly Crew[],
  { phase, pawns }: Moment,
): string {
  if (phase !== "PLAYING") return "";
  const saws = crews.map((crew) => readSaw(pawns, crew));
  const jammed = saws.findIndex(
    ({ jamSteps }) => jamSteps > rules.jamSteps - newsSteps,
  );
  if (jammed >= 0) return `${teamNames[jammed]} hat die Säge verbogen!`;
  const fast = saws.findIndex(({ swing }) => swing >= 0.8);
  return fast < 0 ? "" : `${teamNames[fast]} ist im Schwung!`;
}
