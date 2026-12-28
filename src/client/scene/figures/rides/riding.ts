import type { ClipPlan } from "../clip.ts";

/** What somebody does who sits on something that moves. */
export interface Riding {
  /** Astride of something alive. The hips stay where they are. */
  readonly ride: ClipPlan;
  /** On a seat, with something to hold on to in front. */
  readonly drive: ClipPlan;
  /**
   * With both hands on an oar. At 0, the hands are as far in front as they get,
   * and at 1, they are at the chest.
   */
  readonly row: ClipPlan;
}
