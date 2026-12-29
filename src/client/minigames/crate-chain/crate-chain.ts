import {
  Chains,
  crateChain as rules,
  type CrateChainDetails,
  type GoodsKind,
} from "../../../shared/minigames/crate-chain.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import type { Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { crateChainDemo } from "./demo.ts";
import { createFlatCrateChain } from "./flat-picture.ts";
import {
  createReporter,
  findArrival,
  findHands,
  findHandsPlace,
  listLoad,
} from "./shown-chains.ts";
import { createCrateChainSounds } from "./sounds.ts";

export const crateChain: Minigame = {
  title: "Kistenkette",
  motto: "Fangen, weiterwerfen, Laster vollmachen",
  goal: "Welche Kette hat ihren Laster zuerst voll?",
  explanation:
    "Alles kommt immer schneller. Fische sofort weiterwerfen, die flutschen weg.",
  demo: crateChainDemo,
  keys: [{ keys: "Leertaste", meaning: "Fangen, dann werfen" }],
  verdicts: { winner: "Voll beladen", others: "Halb leer" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, figureCount) {
    const chains = new Chains(details as CrateChainDetails);
    // Until somebody has joined, nobody knows whose keys these are.
    chains.guessOnlyFor(-1);
    let own = -1;
    return {
      move: chains.move,
      get waitingPawns() {
        return chains.createPawns();
      },
      arrange: (pawns) => putInRows(chains, pawns),
      teams: createTeams(chains, figureCount),
      join(position) {
        own = position;
        chains.guessOnlyFor(position);
        chains.lookFrom(position);
      },
      update: (news) => chains.learn(news as CrateChainDetails),
      readMeter: ({ step }) => ({
        value: String(
          Math.ceil(Math.max(0, rules.gameSteps - step) / stepsPerSecond),
        ),
        caption: "Sekunden",
      }),
      readScore(position, moment) {
        const { length } = listLoad(
          chains,
          chains.findPlace(position).team,
          moment,
        );
        const goal = chains.fullTruck;
        return { value: Math.min(goal, length), goal };
      },
      findHappenings: createReporter(chains, () => own),
      findTarget: (position, moment) =>
        findHandsPlace(chains, position, moment),
      describePawn: (position, moment) =>
        describePawn(chains, position, own, moment),
      tellNews: (moment, names) => tellNews(chains, moment, names),
      async loadScenery() {
        const { buildCrateChainScenery, fieldOfView } =
          await import("../../scene/crate-chain/crate-chain-scenery.ts");
        return {
          build: buildCrateChainScenery(chains, () => own),
          fieldOfView,
        };
      },
      flatPicture: createFlatCrateChain(chains),
      sounds: createCrateChainSounds(chains),
    };
  },
};

/** The server does not care who sees which team in front. */
function putInRows(chains: Chains, pawns: readonly Pawn[]): readonly Pawn[] {
  const places = chains.createPawns();
  return pawns.map((pawn, position) => {
    const { y, z } = places[position] ?? pawn;
    return { ...pawn, y, z };
  });
}

function createTeams(chains: Chains, figureCount: number): Team[] {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const findTeam = (team: number) =>
    everybody.filter((position) => chains.findPlace(position).team === team);
  return [
    {
      name: "Blauer Laster",
      task: "Belädt den blauen Laster.",
      keys: [],
      positions: findTeam(0),
    },
    {
      name: "Roter Laster",
      task: "Belädt den roten Laster.",
      keys: [],
      positions: findTeam(1),
    },
  ];
}

const goodsNames: Readonly<Record<GoodsKind, string>> = {
  CRATE: "die Kiste",
  MELON: "die Melone",
  FISH: "den Fisch",
};

/** For so long, a card says what somebody did wrong. */
const shameSteps = 0.9 * stepsPerSecond;

function describePawn(
  chains: Chains,
  position: number,
  own: number,
  moment: Moment,
): string {
  const { phase } = moment;
  if (phase === "EXPLAINING" || phase === "COUNTDOWN") {
    return "Ärmel hoch";
  }
  if (phase === "RANKING") return "hat Rücken";
  const { hands, step } = findHands(chains, position, own, moment);
  const { holds, latest } = hands;
  if (holds) return `hat ${goodsNames[holds.kind]}`;
  if (latest && step - latest.step < shameSteps) {
    if (latest.what === "LOSE") return "Aua, der Fuß";
    if (latest.what === "MISS") return "greift daneben";
  }
  return findArrival(chains, position, own, moment) ? "da kommt was" : "wartet";
}

/** For so long, everybody has to hear about it. */
const newsSteps = 2.5 * stepsPerSecond;

/** Who has just dropped something, or how close it is. */
function tellNews(
  chains: Chains,
  { phase, seenStep }: Moment,
  names: readonly string[],
): string {
  if (phase !== "PLAYING") return "";
  const loads = chains.stateAt(seenStep).map(({ loaded }) => loaded.length);
  const left = chains.fullTruck - Math.max(...loads);
  if (left === 1 || left === 2) return "Gleich ist einer voll!";
  const drops = chains.stateAt(seenStep).flatMap(({ flights }, team) =>
    flights
      .filter(({ lostAt = Infinity }) => lostAt <= seenStep)
      .map(({ lostAt = 0, kind, to }) => ({
        lostAt,
        kind,
        position: chains.findPosition(team, to),
      })),
  );
  const latest = drops.toSorted((one, other) => other.lostAt - one.lostAt)[0];
  if (!latest || seenStep - latest.lostAt > newsSteps) return "";
  return `${names[latest.position]} verliert ${goodsNames[latest.kind]}.`;
}
