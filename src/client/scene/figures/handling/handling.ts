import type { ClipPlan } from "../clip.ts";

/** What somebody does with things that are as large as themselves. */
export interface Handling {
  /** With the hands on something heavy in front, about to push it. */
  readonly brace: ClipPlan;
  /** Both hands up, because something is about to arrive. */
  readonly ready: ClipPlan;
  /** Something large in front of the body, held with both hands. */
  readonly carry: ClipPlan;
  /** Whatever was in the hands leaves them after about a tenth of a second. */
  readonly throwOn: ClipPlan;
}
