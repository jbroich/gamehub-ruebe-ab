import type { ContestPhase } from "../../shared/contest.ts";
import type { Pawn } from "../../shared/movement.ts";

/** Everything about a minigame that changes from one frame to the next. */
export interface Moment {
  readonly phase: ContestPhase;
  /** In seconds, 0 from the start signal on. */
  readonly startsIn: number;
  /** 3, 2, 1. Missing whenever nobody counts. */
  readonly count?: number | undefined;
  /**
   * The step of the rules in which the own pawn is shown, with fractions.
   * Whatever follows from the number of the step has to be drawn for this one.
   */
  readonly step: number;
  /**
   * The step in which everybody else is shown, a bit in the past. If somebody has
   * to react to something, it has to appear in this step: the page tells the
   * server that it saw this one, so a slow connection costs nobody anything.
   */
  readonly seenStep: number;
  /** As they have to be drawn. Everybody has the same position as in the room. */
  readonly pawns: readonly Pawn[];
  /** The positions of whoever won, once that is decided. */
  readonly winners: readonly number[];
}
