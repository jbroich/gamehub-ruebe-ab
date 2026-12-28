import {
  createAislePawns,
  findBay,
  findSchedule,
  type Good,
  moveInAisle,
  type Solution,
  stocktaking as rules,
  type StocktakingDetails,
} from "../../../shared/minigames/stocktaking.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatStocktaking } from "./flat-picture.ts";
import { Stock } from "./stock.ts";

export const stocktaking: Minigame = {
  title: "Inventur",
  motto: "Drei Sekunden ins Regal schauen. Was fehlt danach?",
  explanation:
    "Kaum ist der Rollladen unten, klaut oder vertauscht einer was. Lauf vor das Fach, in dem es nicht mehr stimmt. Wer zuerst da ist und stehen bleibt, kriegt am meisten. Die letzte Runde zählt doppelt.",
  keys: [
    {
      keys: "WASD oder Pfeile",
      meaning: "Laufen. Wo du am Ende stehst, das zählt",
    },
    { keys: "Leertaste", meaning: "Springen. Oben schubst dich keiner" },
    { keys: "Umschalt oder J", meaning: "Schubsen. Weg vom richtigen Fach" },
  ],
  verdicts: { winner: "Merkt sich alles", others: "Nichts gemerkt" },

  /** Nobody is ever out, but everybody may still run and shove. */
  describeExit: () => "",

  start(details) {
    const stock = new Stock(details as StocktakingDetails);
    return {
      move: moveInAisle,
      waitingPawns: createAislePawns((details as StocktakingDetails).places),
      update: (news) => stock.update(news as StocktakingDetails),
      readMeter: (moment) => readMeter(stock, moment),
      describePawn: (position, moment) => describePawn(stock, position, moment),
      tellNews: ({ seenStep, phase }, names) => {
        const solution = stock.solutionAt(seenStep);
        const isNews = solution && phase === "PLAYING";
        return isNews ? tellSolution(solution, names) : "";
      },
      async loadScenery() {
        const { buildStocktakingScenery, fieldOfView } =
          await import("../../scene/stocktaking/stocktaking-scenery.ts");
        return { build: buildStocktakingScenery(stock), fieldOfView };
      },
      flatPicture: createFlatStocktaking(stock),
    };
  },
};

function readMeter({ round }: Stock, { step, seenStep }: Moment) {
  const isLast = round.number === rules.rounds.length - 1;
  const caption = isLast
    ? "Letzte zählt doppelt"
    : `Runde ${round.number + 1} von ${rules.rounds.length}`;
  const { closesAt, reopensAt, endsAt } = findSchedule(round);
  if (seenStep < round.startsAt) return { value: "Achtung!", caption };
  if (seenStep < closesAt) return { value: "Merken!", caption };
  if (seenStep < reopensAt) return { value: "Zu!", caption };
  if (step >= endsAt) return { value: "Stopp!", caption };
  const left = (endsAt - step) / stepsPerSecond;
  return { value: left.toFixed(1).replace(".", ","), caption };
}

function describePawn(
  stock: Stock,
  position: number,
  { phase, pawns, winners, seenStep }: Moment,
): string {
  const pawn = pawns[position];
  if (!pawn) return "";
  if (phase === "EXPLAINING") return "passt gut auf";
  const score = stock.scores[position] ?? 0;
  const total = score === 1 ? "1 Punkt" : `${score} Punkte`;
  if (phase === "RANKING") {
    return winners.includes(position) ? `${total}. Chef!` : total;
  }
  const solution = stock.solutionAt(seenStep);
  if (solution) {
    const earned = solution.points[position] ?? 0;
    return earned > 0
      ? `+${earned}, macht ${score}`
      : `nichts, bleibt ${score}`;
  }
  const { reopensAt } = findSchedule(stock.round);
  if (seenStep < reopensAt) return total;
  return `vor Fach ${findBay(pawn) + 1}`;
}

const nameOf: Readonly<Record<Good, string>> = {
  RADIO: "das Radio",
  GNOME: "der Gartenzwerg",
  FISH: "der Fisch",
  BOOT: "der Stiefel",
  TOASTER: "der Toaster",
  CACTUS: "der Kaktus",
  CLOCK: "der Wecker",
  BOTTLES: "der Schnaps",
  CANS: "das Dosenfutter",
  JAR: "das Gurkenglas",
  LAMP: "die Lampe",
  SAFE: "der Tresor",
  TEDDY: "der Teddy",
  KETTLE: "der Kessel",
};

function tellSolution(
  { change, before, points }: Solution,
  names: readonly string[],
): string {
  const most = Math.max(...points);
  const best = names.filter((_, index) => points[index] === most);
  const list = new Intl.ListFormat("de");
  const praise =
    most > 0
      ? `${list.format(best)} war’s zuerst klar.`
      : "Keiner hat’s gemerkt.";
  const goods = list.format(before.map((good) => nameOf[good]));
  const subject = goods.charAt(0).toUpperCase() + goods.slice(1);
  return `${subject} ${whatHappened[change]}. ${praise}`;
}

const whatHappened: Readonly<Record<Solution["change"], string>> = {
  MISSING: "ist weg",
  REPLACED: "ist jetzt was anderes",
  SWAPPED: "haben getauscht",
};
