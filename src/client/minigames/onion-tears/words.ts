import type { Pair } from "../../../shared/minigames/duel.ts";
import {
  countTears,
  type Ending,
  findMargin,
  onionTears,
  type OnionTearsDetails,
  type Slice,
} from "../../../shared/minigames/onion-tears.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { RoundBreak } from "../minigame.ts";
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

/** Who dared more, for as long as nobody has to look at the next slice. */
export function describeSlice(
  { log, winner }: OnionTearsDetails,
  number: number,
  stepsPast: number,
  names: readonly string[],
): RoundBreak | undefined {
  const slice = log[number];
  // First, everybody has to see it.
  if (!slice || stepsPast < seenAfter) return undefined;
  const { endings, isPractice } = slice;
  const tears = countTears(log.slice(0, number + 1));
  const isLast = winner !== undefined && number === log.length - 1;
  if (isLast) {
    const loser = winner === 0 ? 1 : 0;
    return {
      kind: "END",
      title: `${names[winner]} gewinnt!`,
      reason:
        tears[0] === tears[1]
          ? "Gleich viele Tränen. Das Los entscheidet."
          : `${names[loser]} hat ${tears[loser]} Tränen, ${names[winner]} nur ${tears[winner]}.`,
      winner,
    };
  }
  const outlook = isPractice
    ? "Ab jetzt gibt es Tränen."
    : describeOutlook(tears, names);
  if (endings[0] === endings[1]) {
    const isWet = endings[0] === "LATE";
    return {
      kind: "RESULT",
      title: isWet ? "Beide heulen!" : "Keine Träne!",
      reason: isWet ? "Beide waren zu spät." : "Genau gleich mutig.",
      outlook,
    };
  }
  const best = endings[0] === "BRAVE" ? 0 : 1;
  const other = names[1 - best] ?? "";
  const isLate = endings.includes("LATE");
  return {
    kind: "RESULT",
    title: isLate ? "Zwiebel im Auge!" : `${names[best]} ist mutiger!`,
    reason: isLate
      ? `${other} hat zu spät zugemacht.`
      : `${other} hat zuerst gekniffen.`,
    outlook,
    winner: best,
  };
}

const seenAfter = 0.4 * stepsPerSecond;

function describeOutlook(
  tears: Pair<number>,
  names: readonly string[],
): string | undefined {
  const last = onionTears.mostTears - 1;
  const [isFirstClose, isSecondClose] = tears.map((count) => count >= last);
  if (isFirstClose && isSecondClose) return "Die nächste Träne entscheidet.";
  if (!isFirstClose && !isSecondClose) return undefined;
  return `Noch eine Träne, und ${names[isFirstClose ? 0 : 1]} verliert.`;
}

/** What is different from now on. */
export function announceSlice(number: number, practiceCount: number): string {
  const isPractice = number === 0 && practiceCount > 0;
  return isPractice ? "Zum Üben: Erst kurz vor dem Messer zumachen" : "";
}
