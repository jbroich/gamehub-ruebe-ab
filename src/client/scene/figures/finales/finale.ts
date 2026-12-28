import type { ClipPlan } from "../clip.ts";

/** What somebody does on the winner's stage, or below it. */
export interface Finale {
  /**
   * The big entrance of whoever won. Is played once and ends in a pose that can
   * be looked at for as long as it takes. What flies around, bursts or burns
   * meanwhile follows the times in `scene/finale/acts.ts`.
   */
  readonly triumph: ClipPlan;
  /** Something rotten hits the chest at 0. After that, everybody sulks. */
  readonly pelted: ClipPlan;
}

/** How long it takes until somebody has got over a tomato, in seconds. */
export const peltedSeconds = 1.9;
