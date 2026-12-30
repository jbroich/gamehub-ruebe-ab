import {
  type Crew,
  createCrosscutPawns,
  crosscut as rules,
  type CrosscutDetails,
  findCrew,
  findTop,
  findTurn,
  guessInput,
  type Mallet,
  moveAtSaw,
  readMallet,
  readSaw,
  type Saw,
  teamOf,
} from "../../../shared/minigames/crosscut.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import type {
  KeyHelp,
  Happening,
  Job,
  Minigame,
  ScenePlace,
  Team,
} from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { crosscutDemo } from "./demo.ts";
import { createFlatCrosscut } from "./flat-picture.ts";
import { createCrosscutSounds } from "./sounds.ts";

const pull: KeyHelp = {
  keys: "Leertaste halten",
  meaning: "Säge zu dir ziehen",
};

const teamNames = ["Team Ritsch", "Team Ratsch"] as const;

export const crosscut: Minigame = {
  title: "Baumsäge",
  motto: "Zieht abwechselnd und zersägt den Riesenkürbis zuerst",
  goal: "Zersägt euren Riesenkürbis vor dem anderen Team.",
  demo: crosscutDemo,
  explanation:
    "Zieht abwechselnd: Ist die Säge bei dir, lass los. Zieht ihr beide, verbiegt sie sich und klemmt.",
  // With three at a saw, somebody has another job. So the teams have the keys.
  keys: [],
  verdicts: { winner: "Glatt durch", others: "Steckt noch fest" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, count) {
    const { figureCount } = (details as CrosscutDetails | undefined) ?? {
      figureCount: count,
    };
    const crews = [0, 1].map((team) => findCrew(team, figureCount));
    const teams = teamNames.map((name, team): Team => {
      const positions = Array.from({ length: figureCount }, (_, at) => at);
      const own = positions.filter(
        (position) => teamOf(position, figureCount) === team,
      );
      const jobs = createJobs(crews[team]);
      return {
        name,
        task: `Euer Kürbis steht ${team === 0 ? "links" : "rechts"}.`,
        keys: jobs ? [] : [pull],
        positions: own,
        ...(jobs && { jobs }),
      };
    });
    return {
      move: moveAtSaw,
      guessInput,
      waitingPawns: createCrosscutPawns(figureCount),
      teams,
      update() {},
      readMeter: ({ step }) => ({
        value: `${secondsLeft(step)} s`,
        caption: "bis Feierabend",
      }),
      readScore(position, { pawns }) {
        const crew = crews[teamOf(position, figureCount)];
        const value = crew ? toPercent(readSaw(pawns, crew)) : 0;
        return { value, goal: 100, text: `${value} %` };
      },
      findHappenings: (moment, before) =>
        crews.flatMap((crew, team) =>
          findHappenings(crew, team, moment.pawns, before.pawns),
        ),
      findTarget: (own, moment) =>
        findTarget(crews[teamOf(own, figureCount)], own, moment),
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

/** With three, not everybody does the same. */
function createJobs(crew?: Crew): Job[] | undefined {
  if (crew?.top === undefined) return undefined;
  return [
    {
      name: "An der Säge",
      task: "Zieht abwechselnd. Wer dran ist, sieht es am Griff.",
      keys: [pull],
      positions: [crew.left, crew.right],
    },
    {
      name: "Am Keil",
      task: "Leuchtet der Keil, schlag zu. Sonst klemmt der Schnitt.",
      keys: [{ keys: "Leertaste", meaning: "Zuschlagen" }],
      positions: [crew.top],
    },
  ];
}

function secondsLeft(step: number): number {
  return Math.max(0, Math.ceil((rules.duration - step) / stepsPerSecond));
}

/**
 * In steps that are worth telling. Never 100 before it really is, or nobody
 * would understand the end.
 */
function toPercent({ depth }: Saw): number {
  return Math.floor(depth * 20 + 0.001) * 5;
}

/** In front of the middle of a cut. */
function placeOfCut(team: number, saw: Saw): ScenePlace {
  const x = (team === 0 ? -1 : 1) * rules.stationX;
  return [x, findTop(saw.depth) + 0.3, 0.3];
}

function findHappenings(
  crew: Crew,
  team: number,
  pawns: readonly Pawn[],
  before: readonly Pawn[],
): Happening[] {
  const [saw, last] = [readSaw(pawns, crew), readSaw(before, crew)];
  const happenings: Happening[] = [];
  const sawyers = [crew.left, crew.right];
  if (saw.jamSteps > 0 && last.jamSteps === 0) {
    for (const position of sawyers) {
      happenings.push({ kind: "LOSE", position, text: "Klemmt!" });
    }
  }
  if (saw.swing >= goodSwing && last.swing < goodSwing) {
    for (const position of sawyers) {
      happenings.push({ kind: "TAKE", position, text: "Im Takt!" });
    }
  }
  const [top, topBefore] = [pawns[crew.top ?? -1], before[crew.top ?? -1]];
  if (crew.top === undefined || !top || !topBefore) return happenings;
  const [mallet, known] = [readMallet(top), readMallet(topBefore)];
  const place = { position: crew.top, at: placeOfCut(team, saw) };
  if (mallet.hits > known.hits) {
    happenings.push({ kind: "BRING", ...place, text: "Sitzt!" });
  } else if (mallet.isStuck && !known.isStuck) {
    happenings.push({ kind: "LOSE", ...place, text: "Zu früh!" });
  } else if (mallet.litSteps > 0 && known.litSteps === 0) {
    happenings.push({ kind: "WARN", ...place });
  }
  return happenings;
}

/** From here on, a team is really good. */
const goodSwing = 0.5;
/** For so long, nobody has to look for what their hands are at. In steps. */
const learningSteps = 4 * stepsPerSecond;

function findTarget(
  crew: Crew | undefined,
  own: number,
  { pawns, step }: Moment,
): ScenePlace | undefined {
  const pawn = pawns[own];
  if (!crew || !pawn || step > learningSteps) return undefined;
  if (own === crew.top) return [pawn.x, pawn.y + 0.4, 0.2];
  const inwards = own === crew.left ? 1 : -1;
  return [pawn.x + inwards * 0.64, rules.sawY + 0.3, 0];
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
    ? describeTop(readMallet(pawn))
    : describeSawyer(saw, position === crew.left);
}

function describeTop({ litSteps, busySteps, isStuck }: Mallet): string {
  if (busySteps > 0) return isStuck ? "steckt fest" : "schlägt zu";
  return litSteps > 0 ? "jetzt schlagen" : "wartet auf Licht";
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
