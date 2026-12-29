import type { BoardEvent, Teams } from "../shared/board.ts";
import { areaNames, district } from "../shared/map.ts";
import type { PlayerView } from "../shared/messages.ts";
import { awardTexts, countAs, itemTexts, kioskName } from "./items.ts";

/** Puts what happened into the words of Kresse, one line after the other. */
export function describeNews(
  events: readonly BoardEvent[],
  players: readonly PlayerView[],
): string[] {
  const you = players.find((player) => player.you)?.figure;
  const lines: string[] = [];
  let previous: BoardEvent | undefined;
  for (const event of events) {
    const line =
      event.type === "TURN_STARTED" && event.figure === you
        ? "Du bist dran! Beweg dein Gemüse."
        : describeEvent(event, (figure) => nameOf(players, figure));
    const isPayday = event.type === "PAID_OUT";
    // All figures get paid at once, so that is a single line.
    if (isPayday && previous?.type === event.type) {
      lines.push(`${lines.pop()}, ${line}`);
    } else if (line) {
      lines.push(isPayday ? `Zahltag: ${line}` : line);
    }
    previous = event;
  }
  return lines;
}

export function nameOf(players: readonly PlayerView[], figure: number): string {
  return players.find((player) => player.figure === figure)?.name ?? "Wer?";
}

export function areaOf(pad: number): string {
  const area = district[pad]?.area;
  return area ? areaNames[area] : "";
}

const counts = ["Keiner", "Einer", "Zwei", "Drei", "Vier", "Fünf"];

/** What kind of a game comes, without its name. */
export function describeSides(teams: Teams | undefined): string {
  // Whoever is a traitor would like to stay one.
  if (!teams) return "Wer mit wem? Sagt keiner";
  const [own = 0, others = 0] = teams.map(({ length }) => length);
  if (Math.min(own, others) === 1 && others > 1) return "Einer gegen alle";
  return `${counts[own]} gegen ${(counts[others] ?? "").toLowerCase()}`;
}

/** What somebody does who had the choice and does nothing. */
const refusals = {
  TURF: "lässt das Revier liegen. Geizkragen.",
  SWAP: "bleibt lieber stehen.",
  DUEL: "kneift. Heute keine Keile.",
  KIOSK: `guckt bei ${kioskName} nur. Anfassen kostet.`,
};

/** Why somebody stops at the kiosk for nothing. */
const kioskTroubles = {
  BROKE: "steht am Kiosk und ist blank. Angeschrieben wird nicht.",
  HANDS_FULL: "hat beide Hände voll. Mehr trägt keiner.",
  CLOSED: "steht am Kiosk. Der hat schon Feierabend.",
};

/** Returns nothing for what is only worth looking at. */
function describeEvent(
  event: BoardEvent,
  name: (figure: number) => string,
): string {
  switch (event.type) {
    case "ROUND_STARTED":
      return event.isLast
        ? "Letzte Runde! Danach verschenkt Kresse noch Reviere."
        : `Runde ${event.round}. Würfel raus, ihr Rüben!`;
    case "TURF_DEALT":
      return `${name(event.figure)} kriegt zum Start ein Revier (${areaOf(event.pad)}).`;
    case "PICKED":
      return `${name(event.figure)} nimmt die ${event.die}.`;
    // The die says whose turn it is.
    case "TURN_STARTED":
    case "ROLLED":
    // What comes of it is the news.
    case "DECIDED":
    case "STEPPED":
      return "";
    case "TOLL_PAID": {
      const visit = `${name(event.figure)} latscht durchs Revier von ${name(event.owner)}`;
      return event.amount > 0
        ? `${visit} und blecht ${event.amount} Kohle.`
        : `${visit}. Zu holen gibt es da nichts.`;
    }
    case "CASH_FOUND":
      return `${name(event.figure)} findet ${event.amount} Kohle im Dreck.`;
    case "TURF_CLAIMED":
      return `${name(event.figure)} krallt sich ein Revier für ${event.price} Kohle (${areaOf(event.pad)}).`;
    case "TURF_EXTENDED":
      return `${name(event.figure)} stellt einen Wachturm auf, für ${event.price} Kohle (${areaOf(event.pad)}). Zählt doppelt.`;
    case "TURF_TAKEN_OVER":
      return `${name(event.figure)} nimmt ${name(event.previousOwner)} ein Revier${event.isExtended ? " samt Wachturm" : ""} ab, für ${event.price} Kohle (${areaOf(event.pad)}).`;
    case "OWN_TURF_VISITED":
      return `${name(event.figure)} schaut im eigenen Revier vorbei. Steht noch.`;
    case "TURF_TOO_EXPENSIVE":
      return `Das Revier kostet ${event.price} Kohle. ${name(event.figure)} hat sie nicht.`;
    case "SWAPPED":
      return `${name(event.figure)} tauscht den Platz mit ${name(event.other)}. Ungefragt.`;
    case "TRAPPED":
      return `Falle! ${name(event.figure)} wird abtransportiert (${areaOf(event.to)}).`;
    case "PASSED":
      return `${name(event.figure)} ${refusals[event.kind]}`;
    case "ITEM_BOUGHT":
      return `${name(event.figure)} kauft bei ${kioskName}: ${itemTexts[event.item].name}, ${event.price} Kohle.`;
    case "KIOSK_USELESS":
      return `${name(event.figure)} ${kioskTroubles[event.reason]}`;
    case "THIRD_DIE_USED":
      return `${name(event.figure)} packt einen dritten Würfel aus.`;
    case "TURF_LOCKED":
      return `${name(event.figure)} sperrt ein Revier ab, bis Runde ${event.until} (${areaOf(event.pad)}).`;
    case "CROWBAR_USED":
      return event.hasBrokenLock
        ? `${name(event.figure)} knackt das Schloss mit dem Brecheisen.`
        : `${name(event.figure)} setzt das Brecheisen an und spart ${event.saved} Kohle.`;
    case "CART_RIDDEN":
      return `${name(event.figure)} lässt sich karren (${areaOf(event.to)}).`;
    case "GLUE_SPILLED":
      return `${name(event.figure)} klebt ${name(event.other)} die Füße fest.`;
    case "GLUE_FELT":
      return `${name(event.figure)} klebt fest. Ein Feld, mehr ist nicht drin.`;
    case "LONG_FINGERS_USED":
      return `${name(event.figure)} macht lange Finger bei ${name(event.other)}.`;
    case "CASH_STOLEN":
      return `${name(event.figure)} klaut ${name(event.other)} ${event.amount} Kohle.`;
    case "SOAP_LAID":
      return `${name(event.figure)} lässt Seife liegen (${areaOf(event.pad)}). Vorsicht, glatt.`;
    case "SOAP_SLIPPED":
      return `${name(event.figure)} rutscht auf der ${event.figure === event.owner ? "eigenen Seife" : `Seife von ${name(event.owner)}`} aus. Hier ist Endstation.`;
    case "LOADED_DIE_USED":
      return `${name(event.figure)} holt einen gezinkten Würfel raus.`;
    case "BET_PLACED":
      return `${name(event.figure)} wettet auf ${event.other === event.figure ? "sich selbst" : name(event.other)}.`;
    case "BET_WON":
      return `Wette gewonnen! ${name(event.figure)} kassiert ${event.amount} Kohle.`;
    case "BET_LOST":
      return `Wette verloren. ${name(event.figure)} darf den Schein zerreißen.`;
    case "TURFS_TRADED":
      return `Umzug! ${name(event.figure)} kriegt ein Revier von ${name(event.other)} (${areaOf(event.taken)}) und gibt eins her (${areaOf(event.given)}).`;
    case "TURF_BARRED":
      return `Schloss dran! ${name(event.figure)} steht dumm vor dem Revier von ${name(event.owner)}.`;
    case "SHOW_STARTED":
      return "Die letzte Runde ist vorbei. Alle auf die Bühne!";
    case "AWARDS_MISSING":
      return "Heute gibt es keinen Preis. Alle haben alles gleich oft gemacht.";
    case "AWARD_ANNOUNCED":
      return `${awardTexts[event.award].title}! ${awardTexts[event.award].reason}. Das gibt ein Revier obendrauf.`;
    case "AWARD_GIVEN":
      return `${awardTexts[event.award].title}: ${event.figures.map(name).join(" und ")} (${countAs(event.award, event.count)}).`;
    case "AWARD_COUNTED":
      return `${event.counts.map((count, figure) => `${name(figure)} ${count}`).join(", ")}.`;
    case "RECKONING_STARTED":
      return "Kassensturz! Von hinten nach vorn.";
    case "PLACE_REVEALED":
      return `${event.placement}. Platz: ${event.figures.map(name).join(" und ")}.`;
    case "DECIDER_STARTED":
      return `Bleiben noch ${new Intl.ListFormat("de").format(event.figures.map(name))}.`;
    case "WINNER_REVEALED":
      return event.figures.length > 1
        ? `${event.figures.map(name).join(" und ")} gewinnen!`
        : `${event.figures.map(name).join("")} gewinnt!`;
    case "DUEL_STARTED":
      return `${name(event.challenger)} legt sich mit ${name(event.opponent)} an.`;
    case "DUEL_WON":
      return event.amount > 0
        ? `${name(event.winner)} gewinnt. ${name(event.loser)} rückt ${event.amount} Kohle raus.`
        : `${name(event.winner)} gewinnt, aber ${name(event.loser)} ist blank.`;
    case "DUEL_DRAWN":
      return `${name(event.challenger)} gegen ${name(event.opponent)}: unentschieden. Beide blamiert.`;
    case "STEW_STARTED":
      return `Eintopf! ${name(event.figure)} fliegt rein und zieht alle mit.`;
    case "TEAMS_DRAWN": {
      const list = new Intl.ListFormat("de");
      const sides = event.teams?.map((team) => list.format(team.map(name)));
      return `${describeSides(event.teams)}${sides ? `: ${sides.join(" gegen ")}` : ""}.`;
    }
    case "STEW_LEFTOVERS":
      return `Der Eintopf ist alle. ${name(event.figure)} kratzt ${event.amount} Kohle vom Boden.`;
    case "MINIGAME_STARTED":
      return "Alle antreten, jetzt wird gespielt!";
    case "PAID_OUT":
      return `${name(event.figure)} ${event.amount}`;
    case "FINISHED":
      return "Schluss jetzt! Kassensturz.";
  }
}
