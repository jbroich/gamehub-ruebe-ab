import {
  type Change,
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
import type { Happening, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { demo } from "./demo.ts";
import { createFlatStocktaking } from "./flat-picture.ts";
import { createStocktakingSounds } from "./sounds.ts";
import { Stock } from "./stock.ts";

export const stocktaking: Minigame = {
  title: "Inventur",
  // Short, because a second line would hide a part of the shelf.
  motto: "Was ist im Regal anders?",
  goal: "Lauf vor das Fach, in dem etwas anders ist.",
  demo,
  explanation: "Wer zuerst dort steht, kriegt am meisten.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen" },
    { keys: "Umschalt oder J", meaning: "Andere wegschubsen" },
  ],
  verdicts: { winner: "Merkt sich alles", others: "Nichts gemerkt" },

  /** Nobody is ever out, but everybody may still run and shove. */
  describeExit: () => "",

  start(details, figureCount) {
    const stock = new Stock(details as StocktakingDetails);
    return {
      move: moveInAisle,
      waitingPawns: createAislePawns((details as StocktakingDetails).places),
      update: (news) => stock.update(news as StocktakingDetails),
      readMeter: (moment) => readMeter(stock, moment),
      describePawn: (position, moment) => describePawn(stock, position, moment),
      readScore: (position, { seenStep }) => ({
        value: stock.scoreAt(position, seenStep),
      }),
      findHappenings: (now, before) => {
        // Points are announced anyway, but not that there are none.
        const solution = stock.solutionAt(now.seenStep);
        if (!solution || stock.solutionAt(before.seenStep)) return [];
        return solution.points.flatMap((points, position): Happening[] =>
          points > 0 ? [] : [{ kind: "LOSE", position, text: "Daneben!" }],
        );
      },
      tellNews: ({ seenStep, phase }, names) =>
        phase === "PLAYING" ? tellNews(stock, seenStep, names) : "",
      async loadScenery() {
        const { buildStocktakingScenery, fieldOfView } =
          await import("../../scene/stocktaking/stocktaking-scenery.ts");
        return { build: buildStocktakingScenery(stock), fieldOfView };
      },
      flatPicture: createFlatStocktaking(stock, figureCount),
      sounds: createStocktakingSounds(stock),
    };
  },
};

/** What everybody has to look for in this round, before and after. */
const questions: Readonly<Record<Change, { warning: string; ask: string }>> = {
  MISSING: { warning: "Gleich fehlt was!", ask: "Was fehlt?" },
  REPLACED: { warning: "Gleich ist was anderes drin!", ask: "Was ist neu?" },
};

function changeOf({ round }: Stock): Change {
  return rules.rounds[round.number]?.change ?? "REPLACED";
}

function readMeter(stock: Stock, { step, seenStep }: Moment) {
  const { round } = stock;
  const { warning, ask } = questions[changeOf(stock)];
  const { closesAt, reopensAt, endsAt } = findSchedule(round);
  if (seenStep < closesAt) return { value: "Merken!", caption: warning };
  if (seenStep < reopensAt) return { value: "Zu!", caption: warning };
  if (step >= endsAt) return { value: "Stopp!", caption: ask };
  const left = (endsAt - step) / stepsPerSecond;
  return { value: left.toFixed(1).replace(".", ","), caption: ask };
}

/** What happens next, and afterwards what it was and who knew it. */
function tellNews(
  stock: Stock,
  seenStep: number,
  names: readonly string[],
): string {
  const solution = stock.solutionAt(seenStep);
  if (solution) return tellSolution(solution, names);
  const { round } = stock;
  const { warning, ask } = questions[changeOf(stock)];
  const { closesAt, reopensAt } = findSchedule(round);
  if (seenStep >= reopensAt) return `${ask} Lauf hin!`;
  if (seenStep >= closesAt) return "";
  const isLast = round.number === rules.rounds.length - 1;
  return isLast ? `Letzte Runde, zählt doppelt. ${warning}` : warning;
}

function describePawn(
  stock: Stock,
  position: number,
  { phase, pawns, winners, seenStep }: Moment,
): string {
  const pawn = pawns[position];
  if (!pawn || phase === "EXPLAINING") return "passt gut auf";
  if (phase === "RANKING") {
    return winners.includes(position) ? "der Chef" : "verzählt";
  }
  const solution = stock.solutionAt(seenStep);
  if (solution) {
    return solution.points[position] ? "hat’s gewusst" : "stand daneben";
  }
  const { closesAt, reopensAt } = findSchedule(stock.round);
  if (seenStep < closesAt) return "merkt sich was";
  if (seenStep < reopensAt) return "murmelt";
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
  const praise =
    most > 0
      ? `${new Intl.ListFormat("de").format(best)} war’s zuerst klar.`
      : "Keiner hat’s gemerkt.";
  const good = nameOf[before];
  const subject = good.charAt(0).toUpperCase() + good.slice(1);
  return `${subject} ist ${change === "MISSING" ? "weg" : "ausgetauscht"}. ${praise}`;
}
