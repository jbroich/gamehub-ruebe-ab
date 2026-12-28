import {
  createForkliftPawns,
  CrateYard,
  findRole,
  forklift as rules,
  seats,
  type ForkliftDetails,
} from "../../../shared/minigames/forklift.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { placeOn, speedsOf, unpackKeys } from "../../../shared/vehicle.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Job, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatForklift } from "./flat-picture.ts";
import { createForkliftSounds } from "./sounds.ts";

export const forklift: Minigame = {
  title: "Staplerfahrer",
  motto: "Einer lenkt, einer hebt die Gabel. Klaut die Kisten der anderen",
  explanation:
    "Gabel runter, unter die Kiste, anheben, abhauen. Wer nach 40 Sekunden mehr Kisten hinter der eigenen Linie hat, gewinnt.",
  keys: [],
  verdicts: { winner: "Lager voll", others: "Inventur wird kurz" },

  // Nobody ever goes out.
  describeExit: () => "",

  start(details) {
    const yard = new CrateYard(details as ForkliftDetails);
    return {
      move: yard.move,
      guessInput: ({ ride }) => unpackKeys(ride?.marks[0] ?? 4),
      arrange: (pawns) => arrange(yard.details, pawns),
      waitingPawns: createForkliftPawns(yard.details),
      update() {},
      teams: createTeams(yard.details),
      readMeter: (moment) => readMeter(yard, moment),
      describePawn: (position, moment) => describePawn(yard, position, moment),
      tellNews: (moment) => tellNews(yard, moment),
      async loadScenery() {
        const { buildForkliftScenery, fieldOfView } =
          await import("../../scene/forklift/forklift-scenery.ts");
        return { build: buildForkliftScenery(yard), fieldOfView };
      },
      flatPicture: createFlatForklift(yard),
      sounds: createForkliftSounds(yard),
    };
  },
};

/** Nobody works the fork from anywhere else than from the own forklift. */
function arrange(
  { crews }: ForkliftDetails,
  pawns: readonly Pawn[],
): readonly Pawn[] {
  const seated = [...pawns];
  for (const [driver = -1, lifter = -1] of crews) {
    const [car, pawn] = [pawns[driver], pawns[lifter]];
    if (!car || !pawn) continue;
    const { ahead, aside } = seats.LIFTER;
    const { facingX, facingZ } = car;
    seated[lifter] = {
      ...pawn,
      ...placeOn(car, ahead, aside),
      facingX,
      facingZ,
    };
  }
  return seated;
}

const names = ["Frühschicht", "Spätschicht"] as const;

function createTeams({ crews }: ForkliftDetails): Team[] {
  return crews.map((crew, team) => {
    const [driver = -1, lifter = -1, guard] = crew;
    const jobs: Job[] = [
      {
        name: "Am Steuer",
        task: "Hinfahren, wo es was zu holen gibt.",
        keys: [
          {
            keys: "WASD oder Pfeile",
            meaning: "Fahren, nach hinten im Rückwärtsgang",
          },
        ],
        positions: [driver],
      },
      {
        name: "An der Gabel",
        task: "Heben und absetzen.",
        keys: [
          { keys: "W oder ↑", meaning: "Hoch, die Kiste kommt mit" },
          { keys: "S oder ↓", meaning: "Runter, die Kiste bleibt da" },
        ],
        positions: [lifter],
      },
    ];
    if (guard !== undefined) {
      jobs.push({
        name: "Zu Fuß",
        task: "Kisten von fremden Gabeln schubsen, außer sie hängen zu hoch.",
        keys: [
          {
            keys: "WASD oder Pfeile",
            meaning: "Rennen, auch vor Staplern weg",
          },
          { keys: "Leertaste", meaning: "Springen" },
          { keys: "Umschalt oder J", meaning: "Schubsen" },
        ],
        positions: [guard],
      });
    }
    return {
      name: names[team] ?? "",
      task: team === 0 ? "Euer Lager ist links." : "Euer Lager ist rechts.",
      keys: [],
      positions: crew.toSorted((one, other) => one - other),
      jobs,
    };
  });
}

function readMeter(yard: CrateYard, { step, pawns }: Moment) {
  const left = Math.max(0, rules.duration - step) / stepsPerSecond;
  const [first, second] = yard.countCrates(pawns);
  return {
    value: `${first} : ${second}`,
    caption: left > 0 ? `noch ${formatTime(Math.ceil(left))}` : "Nachspielzeit",
  };
}

function describePawn(
  yard: CrateYard,
  position: number,
  { phase, pawns, winners }: Moment,
): string {
  const { team, role } = findRole(yard.details, position);
  const pawn = pawns[position];
  const fork = yard.readState(pawns).forks[team];
  if (!pawn || !fork) return "";
  if (phase === "RANKING") {
    return winners.includes(position) ? "zählt noch mal nach" : "sucht Kisten";
  }
  if (phase !== "PLAYING") {
    return { DRIVER: "fährt", LIFTER: "hebt die Gabel", GUARD: "zu Fuß" }[role];
  }
  const isLoaded = fork.load !== undefined;
  switch (role) {
    case "DRIVER":
      if (speedsOf(pawn).ahead < -0.5) return isLoaded ? "haut ab" : "piept";
      return isLoaded ? "hat Beute" : "gibt Gas";
    case "LIFTER":
      if (isLoaded) return fork.height > 1 ? "hebt hoch" : "hält fest";
      return fork.height > 0.1 ? "Gabel oben" : "Gabel unten";
    case "GUARD":
      return pawn.staggerSteps > 0 ? "umgefahren" : "passt auf";
  }
}

function tellNews(yard: CrateYard, { phase, step, pawns }: Moment): string {
  if (phase !== "PLAYING" || step < rules.duration) return "";
  const [first, second] = yard.countCrates(pawns);
  return first === second ? "Gleichstand! Die nächste Kiste entscheidet" : "";
}
