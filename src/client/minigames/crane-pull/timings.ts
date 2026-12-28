import type { Timing, Verdict } from "../../../shared/minigames/crane-pull.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";

/** So long, the last pull is still worth a word. */
export const freshSteps = 1.1 * stepsPerSecond;
/** How the last pull of somebody went, if that was just now. */
export function findTiming(
  verdicts: readonly Verdict[],
  position: number,
  seenStep: number,
): { timing: Timing; age: number } | undefined {
  const latest = verdicts.findLast(
    ({ step, timings }) => step <= seenStep && position in timings,
  );
  const timing = latest?.timings[position];
  if (!latest || timing === undefined) return undefined;
  const age = seenStep - latest.step;
  return age <= freshSteps ? { timing, age } : undefined;
}
