import type { AwardKind, ShowEvent } from "../../shared/board.ts";
import type { PlayerView } from "../../shared/messages.ts";
import { awardTexts, countAs } from "../items.ts";
import { nameOf } from "../news.ts";
import type { Standing } from "./standing.ts";

/** What stands in large letters above the stage. */
export interface Headline {
  readonly title: string;
  /** What somebody gets or why. Only where Kresse does not say it. */
  readonly note?: string;
  /** Whose color it has. */
  readonly figure?: number;
}

const list = new Intl.ListFormat("de");
const numbers = ["Null", "Einer", "Zwei", "Drei", "Vier", "Fünf", "Sechs"];

export function describeTurfs(count: number): string {
  return `${count} ${count === 1 ? "Revier" : "Reviere"}`;
}

/** @param standings Only used once everybody may know the winner. */
export function writeHeadline(
  step: ShowEvent,
  players: readonly PlayerView[],
  standings: readonly Standing[],
): Headline {
  const nameAll = (figures: readonly number[]) =>
    list.format(figures.map((figure) => nameOf(players, figure)));
  const only = (figures: readonly number[]) => {
    const [figure, ...others] = figures;
    return figure === undefined || others.length > 0 ? {} : { figure };
  };
  switch (step.type) {
    case "SHOW_STARTED":
      return { title: "Auf die Bühne!" };
    case "AWARDS_MISSING":
      return { title: "Kein Preis!" };
    case "AWARD_ANNOUNCED":
    case "AWARD_COUNTED":
      return {
        title: awardTexts[step.award].title,
        note: "Der Preis: 1 Revier",
      };
    case "AWARD_GIVEN":
      return {
        title: `${nameAll(step.figures)}!`,
        note: describePrize(step.award, step.count),
        ...only(step.figures),
      };
    case "RECKONING_STARTED":
      return { title: "Kassensturz!" };
    case "PLACE_REVEALED":
      return {
        title: `${step.placement}. Platz: ${nameAll(step.figures)}`,
        ...only(step.figures),
      };
    case "DECIDER_STARTED":
      return { title: `${numbers[step.figures.length] ?? "Alle"} noch!` };
    case "WINNER_REVEALED": {
      const { figures } = step;
      const verb = figures.length > 1 ? "gewinnen" : "gewinnt";
      return {
        title: `${nameAll(figures)} ${verb}!`,
        note: explainVictory(standings),
        ...only(figures),
      };
    }
  }
}

function describePrize(award: AwardKind, count: number): string {
  return `${countAs(award, count)}. Dafür gibt’s 1 Revier!`;
}

/** Nobody has to read how a tie is decided if there is none. */
export function explainVictory(standings: readonly Standing[]): string {
  const [best, second] = standings;
  if (!best) return "";
  const own = describeTurfs(best.turfCount);
  if (!second || second.turfCount !== best.turfCount) return own;
  if (second.place === best.place)
    return `${own} und ${best.cash} Kohle, ganz genau gleich`;
  if (second.giftCount !== best.giftCount) {
    return "Gleich viele! Gekauft schlägt geschenkt.";
  }
  return `Gleich viele! Mehr Kohle: ${best.cash} zu ${second.cash}`;
}
