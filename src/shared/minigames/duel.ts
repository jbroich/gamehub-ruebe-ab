// What all duels have in common. They consist of rounds, so that no single
// accident decides, and one of the two always wins in the end.

import { stepsPerSecond } from "../movement.ts";

/** Something for each of the two, the one on the left first. */
export type Pair<Item> = readonly [first: Item, second: Item];

/** Times are in steps. */
export const duelPace = {
  /**
   * Between two rounds: long enough to read who got the point and why, and to be
   * ready for the next one.
   */
  breakSteps: 2.6 * stepsPerSecond,
  /** The end has to be understood as well, before the ranking covers it. */
  finaleSteps: 2.2 * stepsPerSecond,
} as const;

/** Who is ahead. Nobody, if both have equally much. */
export function findLeader([first, second]: Pair<number>): 0 | 1 | undefined {
  if (first === second) return undefined;
  return first > second ? 0 : 1;
}

/** Whether the next point can end it. */
export function isDecisive(score: Pair<number>, goal: number): boolean {
  return Math.max(...score) === goal - 1;
}

/** For the ranking of the rules. */
export function rankPair(winner: 0 | 1 | undefined): readonly number[][] {
  if (winner === undefined) return [[0, 1]];
  return [[winner], [1 - winner]];
}
