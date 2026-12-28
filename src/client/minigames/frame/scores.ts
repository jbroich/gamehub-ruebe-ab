import type { MinigameRound, Score } from "../minigame.ts";
import type { Moment } from "../moment.ts";

/**
 * Whose points are counted together: a team, or everybody on their own. Its
 * number is the position of the pawn, or the one of the team.
 */
export interface ScoreSide {
  readonly positions: readonly number[];
}

export function listScoreSides(
  { teams }: Pick<MinigameRound, "teams">,
  figureCount: number,
): readonly ScoreSide[] {
  return (
    teams?.map(({ positions }) => ({ positions })) ??
    Array.from({ length: figureCount }, (_, position) => ({
      positions: [position],
    }))
  );
}

/** Nothing for a side whose game does not count anything. */
export function readScores(
  { readScore }: Pick<MinigameRound, "readScore">,
  sides: readonly ScoreSide[],
  moment: Moment,
): readonly (Score | undefined)[] {
  return sides.map(({ positions: [first = 0] }) => readScore?.(first, moment));
}

/** What everybody has to see as soon as it happens. */
export interface ScoreChange {
  /** Whose score it is, by the number of the side. */
  readonly side: number;
  /** By how much the number has changed. */
  readonly difference: number;
  /** Whether that is good for them. */
  readonly isGain: boolean;
}

export function findScoreChanges(
  before: readonly (Score | undefined)[],
  now: readonly (Score | undefined)[],
): ScoreChange[] {
  return now.flatMap((score, side) => {
    const last = before[side];
    // Whoever gets their first number has not done anything for it.
    if (!score || !last || score.value === last.value) return [];
    const difference = score.value - last.value;
    const isGain = difference > 0 !== (score.isLowBest ?? false);
    return [{ side, difference, isGain }];
  });
}

/**
 * Whoever is ahead of everybody else. Nobody if several share the first place,
 * because a crown on every second head says nothing.
 */
export function findLeader(
  scores: readonly (Score | undefined)[],
): number | undefined {
  const isLowBest = scores.some((score) => score?.isLowBest);
  const values = scores.map((score) =>
    score ? score.value * (isLowBest ? -1 : 1) : -Infinity,
  );
  const best = Math.max(...values);
  const isAlone = values.filter((value) => value === best).length === 1;
  return isAlone && best > -Infinity ? values.indexOf(best) : undefined;
}

export function writeScore({ value, text }: Score): string {
  return text ?? formatNumber(value, 0, 1);
}

/** How far somebody is on the way to the goal, from 0 to 1. */
export function findProgress({ value, goal }: Score): number | undefined {
  if (goal === undefined || goal === 0) return undefined;
  return Math.min(1, Math.max(0, value / goal));
}

/**
 * Such as "+3" or "−0,50 €": in the same way as the score itself, whatever that
 * looks like. Nothing if it is no plain number, such as a time.
 */
export function writeDifference(difference: number, text?: string): string {
  const sign = difference < 0 ? "−" : "+";
  const size = Math.abs(difference);
  if (text === undefined) return sign + formatNumber(size, 0, 1);
  const numbers = text.match(/\d+(,\d+)?/g) ?? [];
  const [number, ...others] = numbers;
  if (!number || others.length > 0) return "";
  const digits = number.split(",")[1]?.length ?? 0;
  const [before = "", after = ""] = text.split(number);
  return sign + before + formatNumber(size, digits, digits) + after;
}

function formatNumber(value: number, least: number, most: number): string {
  return value.toLocaleString("de", {
    minimumFractionDigits: least,
    maximumFractionDigits: most,
  });
}
