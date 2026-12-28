import type { MovePawns, Pawn } from "../movement.ts";
import type { Random } from "../random.ts";

/** What a minigame needs to begin. */
export interface MinigameStart {
  figureCount: number;
  /** Everything random comes from here, so that the server decides it. */
  random: Random;
}

/**
 * The rules of one round of a minigame, from the start signal to the ranking.
 * Only the server keeps one of these. It knows figures by the position of their
 * pawns.
 */
export interface MinigameRules {
  /** Where the pawns stand while they wait for the start signal. */
  readonly pawns: readonly Pawn[];
  /**
   * What the browser needs besides the pawns, to draw the scene and to predict
   * with the same code. May change, but not in every step.
   */
  readonly details: unknown;
  /**
   * What nobody but the player at this position may know, such as a choice the
   * others are still guessing about. Only that page gets it, whoever watches gets
   * nothing. Everything else is public: `details`, the pawns, and when they
   * change. So the public part may say that somebody has decided, but must look
   * the same whatever that decision is.
   */
  privateDetailsFor?(position: number): unknown;
  /** Is called once for every step, beginning with 1. */
  readonly step: MovePawns;
  /** Whether nothing can change the ranking anymore. */
  readonly isOver: boolean;
  /**
   * Groups of positions from best to worst, equal ones share a group. If the
   * time is up, the ranking counts as it is at that moment.
   */
  rank(): readonly (readonly number[])[];
}
