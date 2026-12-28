import {
  Chains,
  type CrateChainDetails,
  type GoodsKind,
} from "../../../shared/minigames/crate-chain.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatCrateChain } from "./flat-picture.ts";
import { findArrival, findHands, listLoad } from "./shown-chains.ts";
import { createCrateChainSounds } from "./sounds.ts";

export const crateChain: Minigame = {
  title: "Kistenkette",
  motto: "Fangen, weiterwerfen, Laster vollmachen",
  explanation:
    "Was links von der Rutsche kommt, muss rechts auf euren Laster. Wer zuerst voll hat, gewinnt. Was runterfällt, ist Matsch.",
  keys: [
    {
      keys: "Leertaste",
      meaning: "Fangen, genau wenn es ankommt. Ein Versuch pro Teil",
    },
    { keys: "Noch mal", meaning: "Weiterwerfen, so schnell es geht" },
    { keys: "Fisch", meaning: "Nicht festhalten, der ist glitschig" },
  ],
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
      waitingPawns: chains.createPawns(),
      teams: createTeams(chains, figureCount),
      join(position) {
        own = position;
        chains.guessOnlyFor(position);
      },
      update: (news) => chains.learn(news as CrateChainDetails),
      readMeter: (moment) => ({
        value: ([0, 1] as const)
          .map((team) => listLoad(chains, team, moment).length)
          .join(":"),
        caption: `Mit ${chains.fullTruck} ist voll`,
      }),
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

function createTeams(chains: Chains, figureCount: number): Team[] {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const findTeam = (team: number) =>
    everybody.filter((position) => chains.findPlace(position).team === team);
  return [
    {
      name: "Straße",
      task: "Belädt den Laster vorn.",
      keys: [],
      positions: findTeam(0),
    },
    {
      name: "Rampe",
      task: "Belädt den Laster hinten.",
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
  if (loads.includes(chains.fullTruck - 1)) return "Noch ein Teil!";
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
