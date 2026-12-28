import {
  type Ending,
  findMargin,
  type Slice,
} from "../../../shared/minigames/onion-tears.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Moment } from "../moment.ts";
import type { OnionWatch } from "./onion-watch.ts";

/** How long before the knife somebody closed their eyes, for whoever lost. */
export function writeMargin(slice: Slice, position: 0 | 1): string {
  const margin = findMargin(slice, position);
  if (margin === undefined) return "zu spät";
  const seconds = (margin / stepsPerSecond).toLocaleString("de", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${seconds} s vorher`;
}

const endingWords: Readonly<Record<Ending, string>> = {
  LATE: "zu spät",
  COWARD: "gekniffen",
  BRAVE: "eiskalt",
};

/** What the card of somebody says. */
export function describeFace(
  watch: OnionWatch,
  position: 0 | 1,
  moment: Moment,
): string {
  if (moment.phase !== "PLAYING") return "atmet durch";
  const ending = watch.findEnding(position, moment);
  if (ending) return endingWords[ending];
  return watch.isShut(position, moment) ? "hat zu" : "starrt";
}

/** One dry line about how a slice ended. */
export function describeSlice(
  { endings }: Slice,
  names: readonly string[],
): string {
  const [first, second] = endings;
  if (first === second) {
    return first === "LATE" ? "Beide voll erwischt." : "Genau gleich mutig.";
  }
  const loser = names[first === "BRAVE" ? 1 : 0] ?? "";
  return endings.includes("LATE")
    ? `${loser} kriegt die Zwiebel ins Auge.`
    : `${loser} hat zuerst gekniffen.`;
}

/** What is different from now on. */
export function announceSlice(number: number, practiceCount: number): string {
  if (number === practiceCount) return "Ab jetzt gibt es Tränen";
  return number === 0 ? "Zum Üben: Erst kurz vor dem Messer zumachen" : "";
}
