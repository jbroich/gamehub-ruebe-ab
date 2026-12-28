import {
  type Crate,
  createForkliftPawns,
  CrateYard,
  findRole,
  forklift as rules,
  seats,
  sideOf,
  type ForkliftDetails,
} from "../../../shared/minigames/forklift.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { placeOn, speedsOf, unpackKeys } from "../../../shared/vehicle.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Happening, Job, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { forkliftDemo } from "./demo.ts";
import { createFlatForklift } from "./flat-picture.ts";
import { createForkliftSounds } from "./sounds.ts";

export const forklift: Minigame = {
  title: "Staplerfahrer",
  motto: "Einer lenkt, einer hebt die Gabel. Klaut die Kisten der anderen",
  goal: "Wer mehr Kisten im Lager hat, gewinnt.",
  explanation: "Bringt Kisten in euer Lager. Klauen ist erlaubt.",
  demo: forkliftDemo,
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
      readScore: (position, { pawns }) => {
        const { team } = findRole(yard.details, position);
        return { value: yard.countCrates(pawns)[team] ?? 0 };
      },
      findHappenings: (moment, before) => findHappenings(yard, moment, before),
      findTarget: (own, moment) => findTarget(yard, own, moment),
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
  const walking = { keys: "WASD oder Pfeile", meaning: "Laufen" };
  return crews.map((crew, team) => {
    const [driver = -1, lifter = -1, carrier] = crew;
    const jobs: Job[] = [
      {
        name: "Am Steuer",
        task: "Fahr vor eine Kiste und dann heim.",
        keys: [{ ...walking, meaning: "Fahren" }],
        positions: [driver],
      },
      {
        name: "An der Gabel",
        task: "Vor der Kiste hoch, im Lager runter.",
        keys: [
          { keys: "W oder ↑", meaning: "Kiste nehmen" },
          { keys: "S oder ↓", meaning: "Kiste abstellen" },
        ],
        positions: [lifter],
      },
    ];
    if (carrier !== undefined) {
      jobs.push({
        name: "Zu Fuß",
        task: "Trag Kisten von Hand heim.",
        keys: [walking],
        positions: [carrier],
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

/** Who has something new in their hands, and who does not anymore. */
function findHappenings(
  yard: CrateYard,
  { phase, pawns }: Moment,
  { pawns: pawnsBefore }: Moment,
): Happening[] {
  if (phase !== "PLAYING") return [];
  const [now, before] = [pawns, pawnsBefore].map((all) => yard.readState(all));
  const [counts, countsBefore] = [pawns, pawnsBefore].map((all) =>
    yard.countCrates(all),
  );
  const happenings: Happening[] = [];
  yard.details.crews.forEach(([, lifter = -1, carrier = -1], team) => {
    const hasMore = (counts?.[team] ?? 0) > (countsBefore?.[team] ?? 0);
    for (const [position, load, last] of [
      [lifter, now?.forks[team]?.load, before?.forks[team]?.load],
      [carrier, now?.hands[team], before?.hands[team]],
    ] as const) {
      if (load === last) continue;
      const kind =
        load !== undefined ? "TAKE" : hasMore ? "BRING" : ("LOSE" as const);
      happenings.push({ kind, position });
    }
  });
  return happenings;
}

/** To a crate, and with it back home. */
function findTarget(yard: CrateYard, own: number, { pawns }: Moment) {
  const { team, role } = findRole(yard.details, own);
  const { crates, forks, hands } = yard.readState(pawns);
  const isCarrier = role === "CARRIER";
  const me = pawns[isCarrier ? own : (yard.details.crews[team]?.[0] ?? -1)];
  if (!me) return undefined;
  const load = isCarrier ? hands[team] : forks[team]?.load;
  if (load !== undefined) {
    return [sideOf(team) * (yard.zoneX + 1), 0, me.z] as const;
  }
  const distanceTo = ({ x, z }: Crate) => Math.hypot(x - me.x, z - me.z);
  const [next] = crates
    .filter(({ x }) => yard.findOwner(x) !== team)
    .toSorted((one, other) => distanceTo(one) - distanceTo(other));
  return next && ([next.x, rules.crate.height, next.z] as const);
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
    return { DRIVER: "fährt", LIFTER: "hebt die Gabel", CARRIER: "zu Fuß" }[
      role
    ];
  }
  if (role === "CARRIER") {
    if (pawn.staggerSteps > 0) return "umgefahren";
    const { hands } = yard.readState(pawns);
    return hands[team] === undefined ? "sucht was" : "schleppt";
  }
  const isLoaded = fork.load !== undefined;
  if (role === "LIFTER") return isLoaded ? "hat eine Kiste" : "Gabel unten";
  if (isLoaded) return "bringt sie heim";
  return Math.abs(speedsOf(pawn).ahead) > 0.5 ? "gibt Gas" : "steht";
}

function tellNews(yard: CrateYard, { phase, step, pawns }: Moment): string {
  if (phase !== "PLAYING" || step < rules.duration) return "";
  const [first, second] = yard.countCrates(pawns);
  return first === second ? "Gleichstand! Die nächste Kiste entscheidet" : "";
}
