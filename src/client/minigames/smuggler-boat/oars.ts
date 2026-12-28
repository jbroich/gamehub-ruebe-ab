import {
  beats,
  findBeat,
  type Stroke,
} from "../../../shared/minigames/smuggler-boat.ts";

/** In steps, how long a stroke takes, and the way back. */
export const pullSteps = 9;
const recoverSteps = 12;
/** For so many steps, the ring closes around the boat. */
const closingSteps = 30;
/** So long the ring waits for whoever is late, in steps. */
const lateSteps = 6;

/** Where an oar is and how deep, so many steps after a stroke began. */
export function poseOar(stroke: Stroke | undefined, step: number) {
  const age = stroke ? step - stroke.step : Infinity;
  if (age < 0 || age > pullSteps + recoverSteps) return { oar: -1, depth: 0 };
  if (age <= pullSteps) {
    // Whoever is not in time only scratches the water.
    const depth = stroke?.quality === "POOR" ? 0.45 : 1;
    const share = age / pullSteps;
    return { oar: -1 + 2 * share, depth: depth * Math.min(1, share * 5) };
  }
  const share = (age - pullSteps) / recoverSteps;
  return { oar: 1 - 2 * share * share * (3 - 2 * share), depth: 0 };
}

/**
 * How far away the ring still is, from 1 when it appears to 0 when it is time to
 * pull. Nothing as long as there is none.
 * @param stroke The last one of whoever looks at it. After that, the next ring
 * may come.
 */
export function findRing(
  step: number,
  stroke: Stroke | undefined,
): number | undefined {
  const beat = findBeat(step);
  const isDone = stroke?.beat === beat || step > (beats[beat] ?? 0) + lateSteps;
  const next = beats[isDone ? beat + 1 : beat] ?? Infinity;
  const left = (next - step) / closingSteps;
  return left > 1 ? undefined : Math.max(0, left);
}
