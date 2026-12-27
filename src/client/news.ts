import type { BoardEvent } from "../shared/board.ts";
import { areaNames, district } from "../shared/map.ts";
import type { PlayerView } from "../shared/messages.ts";

/** Puts what happened into the words of Kresse, one line after the other. */
export function describeNews(
  events: readonly BoardEvent[],
  players: readonly PlayerView[],
): string[] {
  const lines: string[] = [];
  let previous: BoardEvent | undefined;
  for (const event of events) {
    const line = describeEvent(event, (figure) => nameOf(players, figure));
    const isList = event.type === "ROLLED" || event.type === "PAID_OUT";
    // All figures roll and get paid at once, so that is a single line.
    if (isList && previous?.type === event.type) {
      lines.push(`${lines.pop()}, ${line}`);
    } else if (line) {
      lines.push((listTitles[event.type] ?? "") + line);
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

const listTitles: Partial<Record<BoardEvent["type"], string>> = {
  ROLLED: "Gewürfelt: ",
  PAID_OUT: "Zahltag: ",
};

/** Returns nothing for what is only worth looking at. */
function describeEvent(
  event: BoardEvent,
  name: (figure: number) => string,
): string {
  switch (event.type) {
    case "ROUND_STARTED":
      return `Runde ${event.round}. Würfel raus, ihr Rüben!`;
    case "ROLLED":
      return `${name(event.figure)} ${event.picked}`;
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
    case "TURF_TAKEN_OVER":
      return `${name(event.figure)} nimmt ${name(event.previousOwner)} ein Revier ab, für ${event.price} Kohle (${areaOf(event.pad)}).`;
    case "SWAPPED":
      return `${name(event.figure)} tauscht den Platz mit ${name(event.other)}. Ungefragt.`;
    case "TRAPPED":
      return `Falle! ${name(event.figure)} wird abtransportiert (${areaOf(event.to)}).`;
    case "DUEL_STARTED":
      return `${name(event.challenger)} legt sich mit ${name(event.opponent)} an.`;
    case "DUEL_WON":
      return event.amount > 0
        ? `${name(event.winner)} gewinnt. ${name(event.loser)} rückt ${event.amount} Kohle raus.`
        : `${name(event.winner)} gewinnt, aber ${name(event.loser)} ist blank.`;
    case "DUEL_DRAWN":
      return `${name(event.challenger)} gegen ${name(event.opponent)}: unentschieden. Beide blamiert.`;
    case "MINIGAME_STARTED":
      return "Alle antreten, jetzt wird gespielt!";
    case "PAID_OUT":
      return `${name(event.figure)} ${event.amount}`;
    case "FINISHED":
      return "Schluss jetzt! Kassensturz.";
  }
}
