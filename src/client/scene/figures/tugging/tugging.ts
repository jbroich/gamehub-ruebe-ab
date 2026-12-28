import type { ClipPlan } from "../clip.ts";
import type { LimbPose } from "../pose.ts";

/** What somebody does with something above them that does not want to come. */
export interface Tugging {
  /** Hangs on to it with both hands, and pulls again and again. */
  readonly tug: ClipPlan;
}

/** Up there, just before the next pull. */
export const reachingUp: LimbPose = [
  [0.34, 0.5, 0.85],
  [-0.12, 0.72, 0.66],
];

/** With the whole weight on it. */
export const pulledDown: LimbPose = [
  [0.52, -0.12, 0.8],
  [-0.2, 0.72, 0.68],
];
