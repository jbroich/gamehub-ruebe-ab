import type { OnionResult } from "../../../shared/minigames/onion-tears.ts";
import type { Look } from "./onion-watch.ts";

/** What everybody can read in a face, whether it is true or not. */
export const lookWords: Readonly<Record<Look, string>> = {
  0: "guckt eiskalt",
  1: "schnieft leise",
  2: "hat was im Auge",
  3: "gleich läuft’s",
  SHUT: "macht zu",
  WEEPING: "heult",
};

/** What is left in the end, by the number of tissues. */
export const tissueWords: readonly string[] = [
  "durchnässt",
  "noch 1 Tuch",
  "noch 2 Tücher",
];

export function countInWords(tissues: number): string {
  if (tissues === 0) return "kein Taschentuch mehr";
  return tissues === 1 ? "1 Taschentuch" : `${tissues} Taschentücher`;
}

/** One dry line about how an onion ended. */
export function describeOnion(
  { endings }: OnionResult,
  names: readonly string[],
): string {
  const [first, second] = endings;
  if (first === second) {
    return first === "CRIED"
      ? "Zwei Häufchen Elend."
      : "Beide kneifen. Im selben Moment.";
  }
  const loser = names[first === "HELD" ? 1 : 0] ?? "";
  const ending = first === "HELD" ? second : first;
  return ending === "CRIED"
    ? `${loser} heult Rotz und Wasser.`
    : `${loser} kneift die Augen zu.`;
}
