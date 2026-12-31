import {
  isDecided as isWon,
  isHopeless,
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
  /** The same for a turn in which nothing holds anymore. */
  let toldHopeless = -1;

  return ({ phase, step }) => {
    if (phase !== "PLAYING") return [];
    const situation = course.at(Math.floor(step));
    const happenings: Happening[] = [];
    const { round, pullCount } = situation;
    const pull = `${round}/${pullCount}`;
    if (isDecided(situation) && pullCount > 0 && pull !== toldPull) {
      toldPull = pull;
      const by = situation.pulled?.by ?? 0;
      const at = placeOfNews(by);
      happenings.push(
        situation.phase === "FALLEN"
          ? { kind: "HIT", position: by, at, text: "Rums!" }
          : { kind: "BRING", position: by, at, text: "Hält!" },
      );
    }
    const { since, turn } = situation;
    const isDoomed = situation.phase === "CHOOSING" && isHopeless(situation);
    if (isDoomed && since !== toldHopeless) {
      toldHopeless = since;
      const at = placeOfNews(turn);
      happenings.push({ kind: "WARN", position: turn, at, text: "Nur Rot!" });
    }
    return happenings;
  };
}

const placeOfNews = (position: number) =>
  [sideOf(position) * rules.distance, newsHeight, 0.35] as const;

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
  const isPushedIn = now.phase === "ARRIVING";
  const fallen = isPushedIn ? course.at(now.since - 1) : now;
  if (fallen.phase !== "FALLEN") return undefined;
  const { score, since, round, pulled } = fallen;
  const loser = pulled?.by ?? 0;
  const stepsPast = step - since;
  const wholeBreak = rules.fallSteps + rules.arrivalSteps;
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
  course: Course,
  { since, collapse }: Situation,
  loser: string,
): string {
  const pull = course.pulls.findLast(({ step }) => step <= since);
  // Before it was pulled, everybody could see whether there was a way out.
  if (pull && isHopeless(course.at(pull.step))) {
    return `Für ${loser} war nur noch Rot übrig.`;
  }
  if (pull?.isForced) return `${loser} hat zu lange getrödelt.`;
  return collapse?.isEmpty
    ? `${loser} klaut das letzte Fass im Stockwerk.`
    : `${loser} zieht Rot, und der Stapel kippt.`;
}
