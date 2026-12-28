import {
  type Barrel,
  barrelHockey as rules,
  type BarrelHockeyDetails,
  createBarrelHockeyPawns,
  doubleStep,
  type Goal,
  lastStep,
  overtimeStep,
  countBarrels,
  readBarrels,
  Rink,
} from "../../../shared/minigames/barrel-hockey.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { unpackKeys } from "../../../shared/vehicle.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Meter, Minigame, ScenePlace, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { barrelHockeyDemo } from "./demo.ts";
import { createFlatBarrelHockey } from "./flat-picture.ts";
import { createHappeningFinder } from "./happenings.ts";
import { createBarrelHockeySounds } from "./sounds.ts";

const teamNames = ["Eisheilige", "Frostbeulen"] as const;
/** So long, everybody hears about a goal. */
const newsSteps = 2 * stepsPerSecond;

export const barrelHockey: Minigame = {
  title: "Fasshockey",
  motto: "Das Fass muss ins Tor der anderen",
  goal: "Das Team mit den meisten Toren gewinnt",
  demo: barrelHockeyDemo,
  explanation: `Quer rollt es weit, längs rutscht es kaum. In den letzten ${rules.doubleSeconds} Sekunden zählt jedes Tor doppelt.`,
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen und schieben" },
    { keys: "Umschalt oder J", meaning: "Das Fass wegschubsen" },
  ],
  verdicts: {
    winner: "Eiskalt gewonnen",
    others: "Kaltgestellt",
    draw: "Unentschieden, alle frieren",
  },

  // Nobody ever leaves the ice before it is over.
  describeExit: () => "",

  start(details) {
    const rink = new Rink(details as BarrelHockeyDetails);
    return {
      move: rink.move,
      // Everybody touches the same barrel, so nobody may see it in the past.
      guessInput: ({ ride }) => ({
        ...unpackKeys(ride?.marks[0] ?? 4),
        jump: false,
        shove: false,
      }),
      waitingPawns: createBarrelHockeyPawns(rink.details),
      update(news) {
        rink.details = news as BarrelHockeyDetails;
      },
      readMeter: ({ step }) => readTime(step),
      readScore: (position) => ({
        value: rink.countGoals(rink.teamOf(position)),
        goal: rules.goalsToWin,
      }),
      findHappenings: createHappeningFinder(rink),
      findTarget: (own, { pawns }) => findTarget(own, pawns),
      teams: createTeams(rink),
      describePawn: (position, moment) => describePawn(position, moment, rink),
      tellNews({ step, phase }, names) {
        const goal = rink.details.goals.at(-1);
        if (goal && step - goal.step < newsSteps) {
          return describeGoal(goal, names, rink);
        }
        if (phase === "RANKING") return "";
        if (step >= lastStep) return "Verlängerung! Das nächste Tor zählt";
        const isDouble = step >= doubleStep && step < doubleStep + newsSteps;
        return isDouble ? "Ab jetzt zählt jedes Tor doppelt" : "";
      },
      async loadScenery() {
        const { buildBarrelHockeyScenery, fieldOfView } =
          await import("../../scene/barrel-hockey/barrel-hockey-scenery.ts");
        return { build: buildBarrelHockeyScenery(rink), fieldOfView };
      },
      flatPicture: createFlatBarrelHockey(rink),
      sounds: createBarrelHockeySounds(rink),
    };
  },
};

function readTime(step: number): Meter {
  const isOvertime = step >= lastStep;
  const end = isOvertime ? overtimeStep : lastStep;
  const left = Math.max(0, Math.ceil((end - step) / stepsPerSecond));
  const caption =
    step >= doubleStep ? "Tore zählen doppelt" : "Noch zu spielen";
  return {
    value: formatTime(left),
    caption: isOvertime ? "Verlängerung" : caption,
  };
}

/** The closest barrel that is still in play. */
function findTarget(
  own: number,
  pawns: readonly Pawn[],
): ScenePlace | undefined {
  const me = pawns[own];
  if (!me) return undefined;
  const wayTo = ({ x, z }: Barrel) => Math.hypot(x - me.x, z - me.z);
  const [closest] = readBarrels(pawns)
    .filter(({ restSteps }) => restSteps === 0)
    .toSorted((one, other) => wayTo(one) - wayTo(other));
  return closest && [closest.x, 0, closest.z];
}

function createTeams(rink: Rink): Team[] {
  const { figureCount } = rink.details;
  const isAlone = countBarrels(figureCount) === 1;
  const barrels = isAlone ? "Das Fass muss" : "Beide Fässer müssen";
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  return ([0, 1] as const).map((team) => ({
    name: teamNames[team],
    task:
      team === 0
        ? `Ihr seid die Blauen. ${barrels} rechts ins rote Tor.`
        : `Ihr seid die Roten. ${barrels} links ins blaue Tor.`,
    keys: [],
    positions: everybody.filter((position) => rink.teamOf(position) === team),
  }));
}

function describeGoal(
  { team, by, worth }: Goal,
  names: readonly string[],
  rink: Rink,
): string {
  const name = names[by];
  const count = worth === 2 ? " und zählt doppelt" : "";
  if (!name) return `Tor für das Team ${teamNames[team]}`;
  if (rink.teamOf(by) !== team) return `Eigentor von ${name}`;
  return `${name} trifft${count}`;
}

function describePawn(
  position: number,
  { phase, pawns, winners }: Moment,
  rink: Rink,
): string {
  const pawn = pawns[position];
  if (!pawn) return "";
  if (phase === "EXPLAINING") return "hat kalte Füße";
  if (phase === "RANKING") {
    return winners.includes(position) ? "taut auf" : "eingefroren";
  }
  if (pawn.staggerSteps > 12) return "plattgewalzt";
  if (pawn.staggerSteps > 0) return "rutscht weg";
  const hasBarrel = readBarrels(pawns).some(
    ({ touchedBy, restSteps }) => touchedBy === position && restSteps === 0,
  );
  if (hasBarrel) return "am Fass";
  const homeX = (rink.teamOf(position) === 0 ? -1 : 1) * rink.halfWidth;
  return Math.abs(pawn.x - homeX) < 2.4 ? "hält dicht" : "stürmt";
}
