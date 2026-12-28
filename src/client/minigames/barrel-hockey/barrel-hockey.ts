import {
  barrelHockey as rules,
  type BarrelHockeyDetails,
  createBarrelHockeyPawns,
  doubleStep,
  type Goal,
  lastStep,
  readBarrel,
  Rink,
} from "../../../shared/minigames/barrel-hockey.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { unpackKeys } from "../../../shared/vehicle.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatBarrelHockey } from "./flat-picture.ts";
import { createBarrelHockeySounds } from "./sounds.ts";

const teamNames = ["Eisheilige", "Frostbeulen"] as const;
/** So long, everybody hears about a goal. */
const newsSteps = 2 * stepsPerSecond;

export const barrelHockey: Minigame = {
  title: "Fasshockey",
  motto: "Quer rollt es, längs nicht",
  explanation: `Schläger gibt es keine. Wer im Weg steht, wird plattgewalzt. In den letzten ${rules.doubleSeconds} Sekunden zählt jedes Tor doppelt.`,
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen und das Fass schieben" },
    { keys: "Umschalt oder J", meaning: "Schubsen, vor allem das Fass" },
    { keys: "Leertaste", meaning: "Springen, auch über das Fass" },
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
      readMeter: ({ step, phase }) => ({
        value: `${rink.countGoals(0)}:${rink.countGoals(1)}`,
        caption: phase === "RANKING" ? "Endstand" : describeTime(step),
      }),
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

function describeTime(step: number): string {
  if (step >= lastStep) return "Verlängerung";
  const left = Math.ceil((lastStep - step) / stepsPerSecond);
  return `noch ${formatTime(left)}`;
}

function createTeams(rink: Rink): Team[] {
  const { figureCount } = rink.details;
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  return ([0, 1] as const).map((team) => ({
    name: teamNames[team],
    task:
      team === 0
        ? "Eure Schals sind hell. Das Fass muss nach rechts ins Tor."
        : "Eure Schals sind dunkel. Das Fass muss nach links ins Tor.",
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
  const barrel = readBarrel(pawns);
  if (barrel.touchedBy === position && barrel.restSteps === 0) return "am Fass";
  const homeX = (rink.teamOf(position) === 0 ? -1 : 1) * rink.halfWidth;
  return Math.abs(pawn.x - homeX) < 2.4 ? "hält dicht" : "stürmt";
}
