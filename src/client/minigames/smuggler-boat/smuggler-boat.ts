import {
  benchPlaces,
  Canal,
  createBoats,
  findBench,
  smugglerBoat as rules,
  type Bench,
  type SmugglerBoatDetails,
} from "../../../shared/minigames/smuggler-boat.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { placeOn, unpackKeys } from "../../../shared/vehicle.ts";
import type { Job, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatSmugglerBoat } from "./flat-picture.ts";
import { createSmugglerBoatSounds } from "./sounds.ts";

export const smugglerBoat: Minigame = {
  title: "Schmugglerboot",
  motto: "Einer rudert links, einer rechts. Rammt nicht den Lastkahn",
  explanation:
    "Zieht ihr gleichzeitig, fliegt das Boot. Zieht nur einer, dreht es sich. Wer zuerst am Schleusentor ist, muss es aufdrücken. Das erste Boot bei den Laternen gewinnt.",
  keys: [],
  verdicts: { winner: "Ware an Land", others: "Alles dem Zoll erklären" },

  // Nobody ever goes out.
  describeExit: () => "",

  start(details) {
    const canal = new Canal(details as SmugglerBoatDetails);
    return {
      move: canal.move,
      guessInput: ({ ride }) => unpackKeys(ride?.marks[0] ?? 4),
      arrange: (pawns) => arrange(canal.details, pawns),
      waitingPawns: createBoats(canal.details),
      update() {},
      teams: createTeams(canal.details),
      readMeter: ({ pawns }) => {
        const first = Math.max(...pawns.map(({ x }) => x));
        const left = Math.max(0, Math.ceil(rules.length - first - 1.75));
        return { value: `${left} m`, caption: "bis zum Versteck" };
      },
      describePawn: (position, moment) => describePawn(canal, position, moment),
      tellNews: (moment) => tellNews(canal, moment),
      async loadScenery() {
        const { buildSmugglerBoatScenery, fieldOfView } =
          await import("../../scene/smuggler-boat/smuggler-boat-scenery.ts");
        return { build: buildSmugglerBoatScenery(canal), fieldOfView };
      },
      flatPicture: createFlatSmugglerBoat(canal),
      sounds: createSmugglerBoatSounds(canal),
    };
  },
};

/** Puts everybody back onto their bench. */
function arrange(
  { crews }: SmugglerBoatDetails,
  pawns: readonly Pawn[],
): readonly Pawn[] {
  const seated = [...pawns];
  for (const [lead = -1, ...others] of crews) {
    const boat = pawns[lead];
    if (!boat) continue;
    others.forEach((position, index) => {
      const pawn = pawns[position];
      const bench: Bench = index === 0 ? "RIGHT" : "STERN";
      if (!pawn) return;
      const { facingX, facingZ } = boat;
      const place = placeOn(boat, benchPlaces[bench]);
      seated[position] = { ...pawn, ...place, facingX, facingZ };
    });
  }
  return seated;
}

const names = ["Boot Butterblume", "Boot Nachtschatten"] as const;

function createTeams({ crews }: SmugglerBoatDetails): Team[] {
  const rowing = {
    keys: "Leertaste",
    meaning: "Halten zieht, loslassen holt aus",
  };
  return crews.map((crew, team) => {
    const [left = -1, right = -1, stern] = crew;
    const jobs: Job[] = [
      {
        name: "Linkes Ruder",
        task: "Allein dreht es nach unten.",
        keys: [rowing],
        positions: [left],
      },
      {
        name: "Rechtes Ruder",
        task: "Allein dreht es nach oben.",
        keys: [rowing],
        positions: [right],
      },
    ];
    if (stern !== undefined) {
      jobs.push({
        name: "Am Heck",
        task: "Lenken, und als Einziges nach vorn sehen.",
        keys: [{ keys: "W, S oder ↑, ↓", meaning: "Steuern" }],
        positions: [stern],
      });
    }
    return {
      name: names[team] ?? "",
      task: team === 0 ? "Ihr sitzt im hellen." : "Ihr sitzt im dunklen.",
      keys: [],
      positions: crew.toSorted((one, other) => one - other),
      jobs,
    };
  });
}

function describePawn(
  canal: Canal,
  position: number,
  { phase, pawns, winners }: Moment,
): string {
  const { team, bench } = findBench(canal.details, position);
  if (phase === "RANKING") {
    return winners.includes(position) ? "zählt Kartoffeln" : "war nie hier";
  }
  if (phase !== "PLAYING") {
    return { LEFT: "rudert links", RIGHT: "rudert rechts", STERN: "steuert" }[
      bench
    ];
  }
  const { daze, pulls, oars } = canal.readBoat(pawns, team);
  if (daze > 0) return "sucht das Ruder";
  if (bench === "STERN") {
    const [helm = 0] = pawns[position]?.ride?.gauges ?? [];
    return Math.abs(helm) > 0.5 ? "steuert" : "peilt";
  }
  const side = bench === "LEFT" ? 0 : 1;
  if (!pulls[side]) return "holt aus";
  return oars[side] >= 0.99 ? "bremst" : "zieht";
}

function tellNews(canal: Canal, { phase, pawns }: Moment): string {
  if (phase !== "PLAYING") return "";
  const hit = names.findIndex(
    (_, team) => canal.readBoat(pawns, team).daze > 0,
  );
  if (hit >= 0) return `${names[hit]} hat was gefunden!`;
  const opened = canal.readLock(pawns);
  return opened > 0 && opened < 1 ? "Das Tor geht auf!" : "";
}
