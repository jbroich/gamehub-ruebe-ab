import {
  findLeader,
  isDecisive,
  type Pair,
} from "../../shared/minigames/duel.ts";
import { stepsPerSecond } from "../../shared/movement.ts";
import type { RoundBreak } from "./minigame.ts";

/** So long before a round begins, everybody only has to know that it does. */
const announcedSteps = 0.9 * stepsPerSecond;

/** First everybody has to see it, and only then to read about it. */
const hiddenSteps = 0.4 * stepsPerSecond;

/** The end of a round as everybody sees it. */
export interface RoundEnd {
  /** Including what this round has changed. */
  readonly score: Pair<number>;
  /** Whoever has so many points wins. */
  readonly goal: number;
  /** Who got the point. Nobody, if it was not worth one. */
  readonly winner?: 0 | 1 | undefined;
  /** Why, in one short sentence. */
  readonly reason: string;
  /** Since it has ended, in steps. */
  readonly stepsPast: number;
  /** The number of the next round. */
  readonly next: number;
  /** Until it begins, in steps. Missing if there is none. */
  readonly stepsLeft?: number | undefined;
}

/**
 * What everybody reads between two rounds of a duel in which points count: who
 * got one, why, and what that means. And then, which round comes next.
 */
export function describeRoundEnd(
  { score, goal, winner, reason, next, stepsPast, stepsLeft }: RoundEnd,
  names: readonly string[],
): RoundBreak | undefined {
  if (stepsPast < hiddenSteps) return undefined;
  if (stepsLeft === undefined) {
    const champion = findLeader(score) ?? 0;
    return {
      kind: "END",
      title: `${names[champion]} gewinnt ${score[champion]}:${score[1 - champion]}!`,
      reason,
      winner: champion,
    };
  }
  if (stepsLeft <= announcedSteps) {
    return announceRound(next, describeLead(score, goal, names), {
      isLast: Math.min(...score) === goal - 1,
    });
  }
  return {
    kind: "RESULT",
    title: winner === undefined ? "Kein Punkt!" : `Punkt für ${names[winner]}!`,
    reason,
    winner,
    outlook: describeLead(score, goal, names),
  };
}

export function announceRound(
  number: number,
  reason: string,
  { isLast }: { isLast: boolean },
): RoundBreak {
  const title = isLast ? "Entscheidung!" : `Runde ${number}`;
  return { kind: "NEXT", title, reason, isDecisive: isLast };
}

/** How it stands, and how much is missing. */
export function describeLead(
  score: Pair<number>,
  goal: number,
  names: readonly string[],
): string {
  const leader = findLeader(score);
  if (leader === undefined) {
    return isDecisive(score, goal)
      ? "Gleichstand. Der nächste Punkt gewinnt."
      : `Es steht ${score.join(":")}.`;
  }
  return isDecisive(score, goal)
    ? `${names[leader]} fehlt noch ein Punkt.`
    : `${names[leader]} führt ${score[leader]}:${score[1 - leader]}.`;
}
