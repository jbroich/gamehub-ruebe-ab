import {
  isDecided as isWon,
  sideOf,
  wobblyStack as rules,
  type Course,
  type Situation,
} from "../../../shared/minigames/wobbly-stack.ts";
import { describeRoundEnd } from "../duel-words.ts";
import type { Happening, MinigameRound, RoundBreak } from "../minigame.ts";

/** Where the news about a pull fly up, so that they do not hide the stack. */
const newsHeight = 2;

/** Tells everybody that a pull went well, or that it did not. */
export function createWobblyStackNews(
  course: Course,
): NonNullable<MinigameRound["findHappenings"]> {
  /** The latest pull that everybody has been told about. */
  let toldPull = "";

  return ({ phase, step }) => {
    if (phase !== "PLAYING") return [];
    const situation = course.at(Math.floor(step));
    const happenings: Happening[] = [];
    const { round, pullCount } = situation;
    const pull = `${round}/${pullCount}`;
    if (isDecided(situation) && pullCount > 0 && pull !== toldPull) {
      toldPull = pull;
      const by = situation.pulled?.by ?? 0;
      const at = [sideOf(by) * 2.7, newsHeight, 0.35] as const;
      happenings.push(
        situation.phase === "FALLEN"
          ? { kind: "HIT", position: by, at, text: "Rums!" }
          : { kind: "BRING", position: by, at, text: "Hält!" },
      );
    }
    return happenings;
  };
}

function isDecided({ phase }: Situation): boolean {
  return phase !== "PULLING" && phase !== "BREATHING";
}

/** Whose fault it was, until the next stack stands there. */
export function describeCollapse(
  course: Course,
  step: number,
  names: readonly string[],
): RoundBreak | undefined {
  const now = course.at(Math.floor(step));
  const isPushedIn =
    now.phase === "REFILLING" && now.pullCount === 0 && now.round > 0;
  const fallen = isPushedIn ? course.at(now.since - 1) : now;
  if (fallen.phase !== "FALLEN") return undefined;
  const { score, since, round, pulled } = fallen;
  const loser = pulled?.by ?? 0;
  const stepsPast = step - since;
  const wholeBreak = rules.fallSteps + rules.refillSteps;
  return describeRoundEnd(
    {
      score,
      goal: rules.pointsToWin,
      winner: loser === 0 ? 1 : 0,
      reason: explainCollapse(course, fallen, names[loser] ?? ""),
      stepsPast,
      next: round + 2,
      ...(!isWon(score) && { stepsLeft: wholeBreak - stepsPast }),
    },
    names,
  );
}

function explainCollapse(
  { pulls }: Course,
  { since, collapse }: Situation,
  loser: string,
): string {
  const pull = pulls.findLast(({ step }) => step <= since);
  if (pull?.isForced) return `${loser} hat zu lange getrödelt.`;
  return collapse?.side === 0
    ? `${loser} zieht, und das Brett bricht.`
    : `${loser} zieht, und der Stapel kippt.`;
}
