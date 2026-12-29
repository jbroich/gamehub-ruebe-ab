import {
  type FeintDetails,
  type FeintExchange,
  type FeintMove,
  isLastBite,
  readStandings,
} from "../../../shared/minigames/feint.ts";
import type { RoundBreak } from "../minigame.ts";

/** What a move is called, and what somebody does who does it. */
export const moveWords: Readonly<
  Record<FeintMove, { readonly name: string; readonly doing: string }>
> = {
  STRIKE: { name: "Schlag", doing: "schlägt zu" },
  BLOCK: { name: "Block", doing: "macht dicht" },
  FEINT: { name: "Täuschung", doing: "zeigt ins Leere" },
};

/** One dry line about what just happened, and which move has beaten which. */
export function describeExchange(
  { moves, losses }: FeintExchange,
  names: readonly string[],
): string {
  const [first, second] = moves;
  const isCross = first === "STRIKE" && second === "STRIKE";
  if (isCross) {
    // Nobody can win with both on the floor.
    if (losses[0] + losses[1] === 0) return "Beide treffen. Die Zähne halten.";
    return "Beide treffen. Beide bereuen es.";
  }
  if (losses[0] === 0 && losses[1] === 0) return describeNothing(first, second);
  const winner = losses[0] > 0 ? 1 : 0;
  const [won = "", lost = ""] = [names[winner], names[1 - winner]];
  const isDozing = (winner === 0 ? second : first) === "NOTHING";
  if (isDozing) return `${lost} schläft, ${won} nicht.`;
  switch (winner === 0 ? first : second) {
    case "STRIKE":
      return "Schlag trifft Täuschung.";
    case "BLOCK":
      return "Block stoppt Schlag und gibt zurück.";
    default:
      return "Täuschung foppt Block.";
  }
}

function describeNothing(
  first: FeintMove | "NOTHING",
  second: FeintMove | "NOTHING",
): string {
  if (first !== second) return "Dichtgemacht, und keiner wollte rein.";
  switch (first) {
    case "BLOCK":
      return "Zwei machen dicht. Spannend.";
    case "FEINT":
      return "Beide täuschen. Da ist wirklich nichts.";
    default:
      return "Beide pennen.";
  }
}

/** What everybody reads after an exchange, and once it is all over. */
export function describeBite(
  details: FeintDetails,
  seenStep: number,
  names: readonly string[],
): RoundBreak | undefined {
  const log = details.log.filter(({ step }) => step <= seenStep);
  const exchange = log.at(-1);
  if (!exchange) return undefined;
  const { losses } = exchange;
  const [first, second] = readStandings(log);
  const teeth = [first.teeth, second.teeth] as const;
  const reason = describeExchange(exchange, names);
  const { winner } = details;
  if (winner !== undefined && log.length === details.log.length) {
    const isLot = teeth[0] === teeth[1];
    return {
      kind: "END",
      title: `${names[winner]} gewinnt!`,
      reason: isLot
        ? "Gleich viele Zähne. Das Los entscheidet."
        : `${names[winner]} hat ${countTeeth(teeth[winner])}, ${names[1 - winner]} ${teeth[1 - winner] || "keinen"}.`,
      winner,
    };
  }
  const isBothHit = losses[0] > 0 && losses[1] > 0;
  const loser = losses[0] > 0 ? 0 : 1;
  const count = losses[loser];
  const outlook = isLastBite(log) ? "Jetzt kann es vorbei sein." : undefined;
  if (count === 0) {
    return { kind: "RESULT", title: "Kein Zahn weg!", reason, outlook };
  }
  return {
    kind: "RESULT",
    title: isBothHit
      ? "Autsch, beide!"
      : `${names[loser]} verliert ${count === 1 ? "einen Zahn" : `${count} Zähne`}!`,
    reason,
    outlook,
    winner: isBothHit ? undefined : loser === 0 ? 1 : 0,
  };
}

export function countTeeth(teeth: number): string {
  if (teeth === 0) return "zahnlos";
  return teeth === 1 ? "noch 1 Zahn" : `noch ${teeth} Zähne`;
}
