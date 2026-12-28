import {
  createVans,
  findJob,
  type GetawayDetails,
  getaway as rules,
  Road,
  sideOfSeat,
  throwerZ,
} from "../../../shared/minigames/getaway.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { unpackKeys } from "../../../shared/vehicle.ts";
import type { Happening, Job, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { getawayDemo } from "./demo.ts";
import { createFlatGetaway } from "./flat-picture.ts";
import { createGetawaySounds } from "./sounds.ts";

export const getaway: Minigame = {
  title: "Fluchtwagen",
  motto: "Einer fährt, einer wirft dem Zoll Fässer vor die Reifen",
  goal: "Wer mehr Zollautos abräumt, gewinnt.",
  explanation: "Fahrt vor ein Zollauto und werft. Der Laster zählt fünf.",
  demo: getawayDemo,
  keys: [],
  verdicts: { winner: "Drüben", others: "Sehen die Brücke von unten" },

  // Nobody ever goes out.
  describeExit: () => "",

  start(details) {
    const road = new Road(details as GetawayDetails);
    return {
      move: road.move,
      guessInput: ({ ride }) => unpackKeys(ride?.marks[0] ?? 4),
      arrange: (pawns) => arrange(road, pawns),
      waitingPawns: createVans(road.details),
      update() {},
      teams: createTeams(road.details),
      readMeter: ({ step }) => {
        const left = Math.ceil((rules.duration - step) / stepsPerSecond);
        return { value: `${Math.max(0, left)}`, caption: "bis zur Brücke" };
      },
      readScore: (position, { pawns }) => {
        const { team } = findJob(road.details, position);
        return { value: road.readScore(pawns, team).score };
      },
      findHappenings: (moment, before) => findHappenings(road, moment, before),
      findTarget: (own, moment) => findTarget(road, own, moment),
      describePawn: (position, moment) => describePawn(road, position, moment),
      tellNews: ({ phase, pawns, step }) => {
        if (phase !== "PLAYING") return "";
        const trucks = road
          .readChasers(pawns, step)
          .filter(({ kind, entersAt }) => {
            const age = step - entersAt;
            return kind === "TRUCK" && age < 2.5 * stepsPerSecond;
          });
        return trucks.length > 0 ? "Der Laster: fünf Punkte!" : "";
      },
      async loadScenery() {
        const { buildGetawayScenery, fieldOfView } =
          await import("../../scene/getaway/getaway-scenery.ts");
        return { build: buildGetawayScenery(road), fieldOfView };
      },
      flatPicture: createFlatGetaway(road),
      sounds: createGetawaySounds(road),
    };
  },
};

/** Nobody falls off, whatever happens. */
function arrange(road: Road, pawns: readonly Pawn[]): readonly Pawn[] {
  const seated = [...pawns];
  road.details.crews.forEach((crew, team) => {
    const van = road.vanOf(pawns, team);
    if (!van) return;
    crew.slice(1).forEach((position, index) => {
      const pawn = pawns[position];
      if (!pawn) return;
      const x = van.x + sideOfSeat(index + 1, crew.length);
      seated[position] = { ...pawn, x, z: throwerZ };
    });
  });
  return seated;
}

function createTeams({ crews }: GetawayDetails): Team[] {
  return crews.map((crew, team) => {
    const [driver = -1, ...throwers] = crew;
    const jobs: Job[] = [
      {
        name: "Am Steuer",
        task: "Fahr vor die Zollautos.",
        keys: [{ keys: "A, D oder ←, →", meaning: "Lenken" }],
        positions: [driver],
      },
      {
        name: "Auf der Ladefläche",
        task: "Wirf, wenn ein Zollauto hinter euch ist.",
        keys: [{ keys: "Leertaste", meaning: "Fass werfen" }],
        positions: throwers,
      },
    ];
    return {
      name: team === 0 ? "Kresse-Express" : "Eilgut Schwarz",
      task: team === 0 ? "Der helle Wagen." : "Der dunkle Wagen.",
      keys: [],
      positions: crew.toSorted((one, other) => one - other),
      jobs,
    };
  });
}

function findHappenings(
  road: Road,
  { phase, pawns }: Moment,
  { pawns: pawnsBefore }: Moment,
): Happening[] {
  if (phase !== "PLAYING") return [];
  const happenings: Happening[] = [];
  const before = road.readHits(pawnsBefore);
  for (const { chaser, step, position, place } of road.readHits(pawns)) {
    const isOld = before.some(
      (hit) => hit.step === step && hit.position === position,
    );
    if (isOld) continue;
    // What the hit is worth flies up on its own.
    const at = [place.x, 1.8, place.z] as const;
    const isGone = road.isGone(pawns, chaser);
    happenings.push(
      isGone
        ? { kind: "BRING", position, at }
        : { kind: "HIT", at, text: "Wackelt!" },
    );
  }
  road.details.crews.forEach(([driver = -1], team) => {
    const [van, last] = [pawns, pawnsBefore].map((all) =>
      road.vanOf(all, team),
    );
    if (!van || !last || van.staggerSteps <= last.staggerSteps) return;
    happenings.push({ kind: "HIT", position: driver, text: "Gerammt!" });
  });
  return happenings;
}

/** The driver has to get in front of somebody, and the others aim at them. */
function findTarget(road: Road, own: number, { pawns, step }: Moment) {
  const { team, job } = findJob(road.details, own);
  const van = road.vanOf(pawns, team);
  if (!van) return undefined;
  const [next] = road
    .readChasers(pawns, step)
    .filter(({ isWarning, z }) => !isWarning && z < 13)
    .toSorted(
      (one, other) => Math.abs(one.x - van.x) - Math.abs(other.x - van.x),
    );
  if (!next) return undefined;
  const target =
    job === "DRIVER"
      ? ([next.x, 0, 0] as const)
      : ([next.x, 1.5, next.z] as const);
  return target;
}

function describePawn(
  road: Road,
  position: number,
  { phase, pawns, winners }: Moment,
): string {
  if (phase === "RANKING") {
    return winners.includes(position) ? "winkt zurück" : "wartet auf den Zoll";
  }
  const { team, job } = findJob(road.details, position);
  const isDriver = job === "DRIVER";
  if (phase !== "PLAYING") return isDriver ? "fährt" : "wirft";
  if ((road.vanOf(pawns, team)?.staggerSteps ?? 0) > 0) return "gerammt!";
  if (isDriver) return "fährt";
  const isReady = (pawns[position]?.shoveCoolDownSteps ?? 0) === 0;
  return isReady ? "hat ein Fass" : "holt ein Fass";
}
