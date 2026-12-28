import type { MinigameRules } from "../../../src/shared/minigames/rules.ts";
import type { Input, Pawn } from "../../../src/shared/movement.ts";
import type { Random } from "../../../src/shared/random.ts";

/** Decides what everybody does in a step, in the order of the pawns. */
export type SteerAll = (pawns: readonly Pawn[], step: number) => Input[];

/**
 * A round of a minigame that always runs the same way, for pictures of it. The
 * figures follow a script instead of bots, because a better bot is no reason for
 * a new reference image.
 */
export interface Example {
  /** The one step in the reference image. Has to show what the game is about. */
  readonly referenceStep: number;
  /** Which seed belongs to the reference image. */
  readonly seed: number;
  readonly figureCount: number;
  /**
   * Who takes part, by the position in `gang`. Without it, the first ones. May
   * name more than there are, for pictures with another number of them.
   */
  readonly characters?: readonly number[];
  /** The position of the own figure. */
  readonly own: number;
  /** Everything random in the rules comes from here. */
  createRandom(seed: number): Random;
  /** Is called once for every round. */
  steer(rules: MinigameRules): SteerAll;
}
