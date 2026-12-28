import {
  beats,
  benchPlaces,
  bowLength,
  Canal,
  createBoats,
  findBench,
  smugglerBoat as rules,
  type SmugglerBoatDetails,
  type Stroke,
} from "../../../shared/minigames/smuggler-boat.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { placeOn, unpackKeys } from "../../../shared/vehicle.ts";
import type { Happening, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { smugglerBoatDemo } from "./demo.ts";
import { createFlatSmugglerBoat } from "./flat-picture.ts";
import { createSmugglerBoatSounds } from "./sounds.ts";

export const smugglerBoat: Minigame = {
  title: "Schmugglerboot",
  motto: "Alle ziehen im selben Takt",
  goal: "Das erste Boot bei den Laternen gewinnt.",
  explanation: "Drück, wenn der gelbe Ring das Boot berührt.",
  demo: smugglerBoatDemo,
  keys: [],
  verdicts: { winner: "Ware an Land", others: "Alles dem Zoll erklären" },

  // Nobody ever goes out.
  describeExit: () => "",

  start(details) {
    const canal = new Canal(details as SmugglerBoatDetails);
    let own = -1;
    return {
      move: canal.move,
      guessInput: ({ ride }) => unpackKeys(ride?.marks[0] ?? 4),
      arrange: (pawns) => arrange(canal, pawns),
      waitingPawns: createBoats(canal.details),
      join(position) {
        own = position;
      },
      update() {},
      teams: createTeams(canal.details),
      readMeter: ({ pawns }) => {
        const first = Math.max(...pawns.map(({ x }) => x));
        const left = Math.max(0, Math.ceil(rules.length - first - bowLength));
        return { value: `${left} m`, caption: "bis zu den Laternen" };
      },
      readScore: (position, { pawns }) => {
        const { team } = findBench(canal.details, position);
        const way = canal.leadOf(pawns, team)?.x ?? 0;
        const value = 10 * Math.floor(Math.max(0, way) / 10);
        return { value, text: `${value} m` };
      },
      // There is nowhere to go, but everybody has to find their own boat.
      findTarget: (own, { pawns }) => {
        const boat = canal.leadOf(pawns, findBench(canal.details, own).team);
        return boat && [boat.x, 1.4, boat.z];
      },
      findHappenings: (moment, before) =>
        findHappenings(canal, own, moment, before),
      describePawn: (position, moment) => describePawn(canal, position, moment),
      tellNews: ({ phase, pawns }) => {
        const opened = canal.readGate(pawns);
        const isMoving = phase === "PLAYING" && opened > 0 && opened < 1;
        return isMoving ? "Drückt das Tor auf!" : "";
      },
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
function arrange(canal: Canal, pawns: readonly Pawn[]): readonly Pawn[] {
  const seated = [...pawns];
  canal.details.crews.forEach((crew, team) => {
    const boat = canal.leadOf(pawns, team);
    if (!boat) return;
    crew.slice(1).forEach((position, index) => {
      const pawn = pawns[position];
      if (!pawn) return;
      const place = placeOn(boat, benchPlaces[index + 1] ?? 0);
      seated[position] = { ...pawn, ...place, velocityX: boat.velocityX };
    });
  });
  return seated;
}

function createTeams({ crews }: SmugglerBoatDetails): Team[] {
  return crews.map((crew, team) => ({
    name: team === 0 ? "Boot Butterblume" : "Boot Nachtschatten",
    task: team === 0 ? "Ihr sitzt im hellen." : "Ihr sitzt im dunklen.",
    keys: [{ keys: "Leertaste", meaning: "Alle zusammen ziehen" }],
    positions: crew.toSorted((one, other) => one - other),
  }));
}

/** What a stroke was like, in one or two words. */
function rate({ beat, quality, step }: Stroke): string {
  if (quality === "GOOD") return "Genau!";
  return step < (beats[beat] ?? 0) ? "Zu früh" : "Zu spät";
}

function findHappenings(
  canal: Canal,
  own: number,
  { phase, pawns }: Moment,
  { pawns: pawnsBefore }: Moment,
): Happening[] {
  if (phase !== "PLAYING") return [];
  const happenings: Happening[] = [];
  canal.details.crews.forEach((crew, team) => {
    // Six people pull every second. Everybody only gets to read their own.
    if (own >= 0 && !crew.includes(own)) return;
    const [state, before] = [pawns, pawnsBefore].map((all) =>
      canal.readBoat(all, team),
    );
    const boat = canal.leadOf(pawns, team);
    if (!state || !before || !boat) return;
    if (state.togetherAt > before.togetherAt) {
      const at = [boat.x + 1, 2.3, boat.z] as const;
      happenings.push({ kind: "BRING", at, text: "Zusammen!" });
      return;
    }
    const bench = crew.indexOf(own);
    const stroke = state.strokes[bench];
    if (!stroke || stroke.step === before.strokes[bench]?.step) return;
    const kind = stroke.quality === "GOOD" ? "BRING" : "LOSE";
    happenings.push({ kind, position: own, text: rate(stroke) });
  });
  return happenings;
}

function describePawn(
  canal: Canal,
  position: number,
  { phase, pawns, winners }: Moment,
): string {
  if (phase === "RANKING") {
    return winners.includes(position) ? "zählt Kartoffeln" : "war nie hier";
  }
  const { team, bench } = findBench(canal.details, position);
  const stroke = canal.readBoat(pawns, team).strokes[bench];
  if (phase !== "PLAYING" || !stroke) return "hat ein Ruder";
  return { GOOD: "im Takt", FAIR: "fast im Takt", POOR: "aus dem Takt" }[
    stroke.quality
  ];
}
