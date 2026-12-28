import {
  type Good,
  goods,
  type Sale,
  sumUp,
} from "../../../shared/minigames/black-market.ts";
import type { Moment } from "../moment.ts";
import { findProfit, type MarketWatch } from "./market-watch.ts";

export const goodNames: Readonly<Record<Good, string>> = {
  GOLD: "Goldbarren",
  SILVER: "Silberlöffel",
  TRUFFLE: "Trüffel",
  SOUP: "Dosensuppe",
  SHOE: "Alter Schuh",
  FISH: "Fisch von gestern",
  RAT: "Ratte",
  STINK_BOMB: "Stinkbombe",
};

export function countToads(toads: number): string {
  return toads === 1 ? "1 Kröte" : `${toads} Kröten`;
}

/** With a sign that is as wide as a plus. */
export function formatValue(value: number): string {
  if (value === 0) return "0";
  return value > 0 ? `+${value}` : `−${-value}`;
}

export function valueOf(good: Good): string {
  return formatValue(goods[good]);
}

/** One dry line about how a sale ended. */
export function describeSale(sale: Sale, names: readonly string[]): string {
  const { buyer } = sale;
  const worth = sumUp(sale);
  if (buyer === undefined) {
    return worth > 0
      ? `Keiner traut sich. Drin war Ware für ${countToads(worth)}.`
      : "Keiner will sie. Alles richtig gemacht.";
  }
  const name = names[buyer] ?? "";
  const profit = findProfit(sale);
  if (profit >= 7) return `${name} macht das Geschäft der Nacht.`;
  if (profit > 0) return `${name} macht ${countToads(profit)} gut.`;
  if (profit === 0) return `${name} hat davon genau gar nichts.`;
  if (profit <= -7) return `${name} wird das nie wieder erwähnen.`;
  return `${name} zahlt ${countToads(-profit)} drauf.`;
}

/** What the card of somebody says about how it goes for them. */
export function describeBidder(
  watch: MarketWatch,
  position: number,
  moment: Moment,
): string {
  const { phase } = moment;
  if (phase === "EXPLAINING" || phase === "COUNTDOWN") return "wartet";
  if (phase === "RANKING") {
    return countToads(watch.readPurses(moment)[position] ?? 0);
  }
  const scene = watch.findScene(moment);
  if (!scene) return watch.isDone(position, moment) ? "fertig" : "grübelt";
  if (position !== scene.sale.buyer) return "guckt zu";
  if (!scene.isTotalKnown) return "kauft";
  return findProfit(scene.sale) < 0 ? "verliert" : "gewinnt";
}

/** What is special about the crate that has just come. */
export function announceCrate(crate: number, count: number): string {
  if (crate === 0) return "Erste Kiste: alles offen";
  if (crate === 1) return "Ab jetzt sieht jeder etwas anderes";
  return crate === count - 1 ? "Letzte Kiste, doppelt voll" : "";
}

/** Above the heads: first who is done, then all bids at once, then only one. */
export function describeTag(
  watch: MarketWatch,
  position: number,
  moment: Moment,
): string {
  if (moment.phase !== "PLAYING") return "";
  const scene = watch.findScene(moment);
  if (!scene) return watch.isDone(position, moment) ? "steht" : "";
  const { sale, outCount } = scene;
  const bid = sale.bids[position] ?? 0;
  if (outCount > 0) return position === sale.buyer ? String(bid) : "";
  return bid === 0 ? "nix" : String(bid);
}
