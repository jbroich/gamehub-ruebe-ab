import type { Performance } from "../figures/follow-pawn.ts";

/** Until the blow has been seen, and before everybody gets ready again. */
const [shownFrom, readyFor] = [0.7, 0.75];

/**
 * Between two rounds of a duel: one of the two is happy, and the other one is
 * not. Everybody understands that before they have read a single word.
 */
export function performRoundEnd(
  position: number,
  {
    winner,
    secondsPast,
    secondsLeft = Infinity,
  }: {
    /** Nobody, if the round was not worth a point. */
    readonly winner: number | undefined;
    readonly secondsPast: number;
    /** Until the next round begins, if there is one. */
    readonly secondsLeft?: number | undefined;
  },
): Performance | undefined {
  if (secondsPast < shownFrom || secondsLeft < readyFor) return undefined;
  const isHappy = winner === position;
  if (winner === undefined || !isHappy) return { action: "SULK" };
  return { action: "CHEER", seconds: secondsPast - shownFrom };
}
