import {
  type Haul,
  loadingRamp,
  type Ramp,
} from "../../../shared/minigames/loading-ramp.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";

/** So long before it leaves, a truck is already below its platform. */
const waitingSteps = 26;
/** So long after it has brought one, it still stands there. */
const unloadingSteps = 16;
/** With the truck so far away, somebody still lands on its roof. */
const largestRoofOffset = 1;

/** Where a truck is during a step, in front of the place of its platform. */
export function findTruckOffset(haul: Haul, step: number): number {
  const isComing = step < haul.step;
  const early = haul.kind === "LEAVE" ? waitingSteps : 0;
  const late = haul.kind === "ARRIVE" ? unloadingSteps : 0;
  const steps = isComing ? haul.step - early - step : step - haul.step - late;
  const seconds = Math.max(0, steps) / stepsPerSecond;
  return (loadingRamp.truckAcceleration * seconds ** 2) / 2;
}

/** The truck whose roof is below somebody who falls off the front edge. */
export function findRoof(
  ramp: Ramp,
  x: number,
  step: number,
): Haul | undefined {
  return ramp.details.hauls.findLast(
    (haul) =>
      Math.abs(ramp.findBayX(haul.bay) - x) < loadingRamp.bayWidth / 2 &&
      findTruckOffset(haul, step) < largestRoofOffset,
  );
}
