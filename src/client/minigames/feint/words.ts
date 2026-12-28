import type {
  FeintExchange,
  FeintMove,
} from "../../../shared/minigames/feint.ts";

/** What a move is called, and what somebody does who does it. */
export const moveWords: Readonly<
  Record<FeintMove, { readonly name: string; readonly doing: string }>
> = {
  STRIKE: { name: "Schlag", doing: "schlägt zu" },
  BLOCK: { name: "Block", doing: "macht dicht" },
  FEINT: { name: "Täuschung", doing: "zeigt ins Leere" },
};

/** One dry line about what just happened. */
export function describeExchange(
  { moves, losses }: FeintExchange,
  names: readonly string[],
): string {
  const [first, second] = moves;
  if (losses[0] > 0 && losses[1] > 0) return "Beide treffen. Beide bereuen es.";
  if (losses[0] === 0 && losses[1] === 0) return describeNothing(first, second);
  const winner = losses[0] > 0 ? 1 : 0;
  const [won = "", lost = ""] = [names[winner], names[1 - winner]];
  const isDozing = (winner === 0 ? second : first) === "NOTHING";
  if (isDozing) return `${lost} schläft, ${won} nicht.`;
  switch (winner === 0 ? first : second) {
    case "STRIKE":
      return `${lost} zeigt noch, ${won} haut schon.`;
    case "BLOCK":
      return `${won} hält dicht und gibt zurück.`;
    default:
      return `${lost} hat wirklich hingeguckt.`;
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
      return "Da drüben ist wirklich nichts.";
    default:
      return "Beide pennen.";
  }
}

export function countTeeth(teeth: number): string {
  if (teeth === 0) return "zahnlos";
  return teeth === 1 ? "noch 1 Zahn" : `noch ${teeth} Zähne`;
}
