import {
  createVans,
  findJob,
  isInSlipstream,
  getaway as rules,
  Road,
  vanLength,
  vanPlaces,
  wayOf,
  type GetawayDetails,
} from "../../../shared/minigames/getaway.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { placeOn, unpackKeys } from "../../../shared/vehicle.ts";
import type { Job, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatGetaway } from "./flat-picture.ts";
import { createGetawaySounds } from "./sounds.ts";

export const getaway: Minigame = {
  title: "Fluchtwagen",
  motto: "Einer fährt, einer wirft den Verfolgern Ballast vor die Reifen",
  explanation:
    "Beide Wagen hauen ab, und gleich geht die Brücke hoch. Dicht hinter dem anderen zieht der Windschatten. Wer zuerst auf der Brücke ist, gewinnt.",
  keys: [],
  verdicts: { winner: "Drüben", others: "Sehen die Brücke von unten" },

  // Nobody ever goes out.
  describeExit: () => "",

  start(details) {
    const road = new Road(details as GetawayDetails);
    return {
      move: road.move,
      guessInput: ({ ride }) => unpackKeys(ride?.marks[0] ?? 4),
      arrange: (pawns) => arrange(road.details, pawns),
      waitingPawns: createVans(road.details),
      update() {},
      teams: createTeams(road.details),
      readMeter: ({ pawns }) => {
        const first = Math.max(...pawns.map(wayOf));
        const left = Math.ceil(rules.length - first - vanLength);
        return { value: `${Math.max(0, left)} m`, caption: "bis zur Brücke" };
      },
      describePawn: (position, moment) => describePawn(road, position, moment),
      tellNews: (moment) => tellNews(road, moment),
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
function arrange(
  { crews }: GetawayDetails,
  pawns: readonly Pawn[],
): readonly Pawn[] {
  const seated = [...pawns];
  for (const [driver = -1, ...others] of crews) {
    const van = pawns[driver];
    if (!van) continue;
    others.forEach((position, index) => {
      const pawn = pawns[position];
      if (!pawn) return;
      const { facingX, facingZ } = van;
      const job = index === 0 ? "THROWER" : "SWEEPER";
      const place = placeOn(van, vanPlaces[job]);
      seated[position] = { ...pawn, ...place, facingX, facingZ };
    });
  }
  return seated;
}

const names = ["Kresse-Express", "Eilgut Schwarz"] as const;

function createTeams({ crews }: GetawayDetails): Team[] {
  return crews.map((crew, team) => {
    const [driver = -1, thrower = -1, sweeper] = crew;
    const jobs: Job[] = [
      {
        name: "Am Steuer",
        task: "Ausweichen und drängeln.",
        keys: [
          { keys: "A, D oder ←, →", meaning: "Lenken" },
          { keys: "S oder ↓", meaning: "Bremsen. Muss nicht" },
        ],
        positions: [driver],
      },
      {
        name: "Auf der Ladefläche",
        task: "Ballast abwerfen, das macht auch leichter.",
        keys: [
          { keys: "Leertaste", meaning: "Werfen. Es reicht für acht" },
          { keys: "A, D oder ←, →", meaning: "Dabei halten: zur Seite" },
        ],
        positions: [thrower],
      },
    ];
    if (sweeper !== undefined) {
      jobs.push({
        name: "Auf der Haube",
        task: "Fremden Ballast wegfegen.",
        keys: [
          { keys: "A, D oder ←, →", meaning: "Besen zur Seite halten" },
          { keys: "Leertaste", meaning: "Fegen, kurz bevor es kracht" },
        ],
        positions: [sweeper],
      });
    }
    return {
      name: names[team] ?? "",
      task: team === 0 ? "Der helle Wagen." : "Der dunkle Wagen.",
      keys: [],
      positions: crew.toSorted((one, other) => one - other),
      jobs,
    };
  });
}

function describePawn(
  road: Road,
  position: number,
  { phase, pawns, winners }: Moment,
): string {
  const { team, job } = findJob(road.details, position);
  const pawn = pawns[position];
  if (!pawn) return "";
  if (phase === "RANKING") {
    return winners.includes(position) ? "winkt zurück" : "wartet auf den Zoll";
  }
  if (phase !== "PLAYING") {
    return { DRIVER: "fährt", THROWER: "wirft", SWEEPER: "fegt" }[job];
  }
  const { stock, sweepCoolDown } = road.readVan(pawns, team);
  if (pawn.staggerSteps > 0)
    return job === "DRIVER" ? "schleudert" : "hält sich";
  if (job === "THROWER") {
    return stock === 0 ? "wirft nichts mehr" : `noch ${stock} Stück`;
  }
  if (job === "SWEEPER") return sweepCoolDown > 0 ? "fegt" : "hat den Besen";
  const other = pawns[road.details.crews[1 - team]?.[0] ?? -1];
  if (!other) return "";
  if (isInSlipstream(pawn, other)) return "im Windschatten";
  return wayOf(pawn) > wayOf(other) ? "vorn" : "im Gegenwind";
}

function tellNews(road: Road, { phase, pawns }: Moment): string {
  if (phase !== "PLAYING") return "";
  const hit = road.details.crews.findIndex(
    ([driver = -1]) => (pawns[driver]?.staggerSteps ?? 0) > 0,
  );
  return hit < 0 ? "" : `${names[hit]} schleudert!`;
}
