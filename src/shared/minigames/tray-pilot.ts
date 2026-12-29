// Which key brings a tray past whatever comes next. Bots need it, and so do the
// examples that show how it is done.

import { stepsPerSecond, type Pawn } from "../movement.ts";
import { findHam, type Hazard, iceRamp } from "./ice-ramp.ts";
import { trayRadius, type TrayRun, wayOf } from "./tray-ride.ts";

export interface PilotPlan {
  /** So many meters before something, it begins to think about it. */
  readonly sight: number;
  /** How old the news about the tray are, in steps. */
  readonly late: number;
  /**
   * By how much it misses the best way past a row, in meters. Undefined if it does
   * not see it at all.
   */
  errorFor(row: number): number | undefined;
}

/** @returns -1 for the key to the left, 1 for the right one, or 0. */
export function findSide(
  run: TrayRun,
  me: Pawn,
  step: number,
  { sight, late, errorFor }: PilotPlan,
): number {
  const { ramp } = run;
  const ago = late / stepsPerSecond;
  const speed = Math.max(3, -me.velocityZ);
  const way = wayOf(me) + speed * ago;
  const x = me.x + me.velocityX * ago;
  const next = ramp.hazards.find(
    (hazard) =>
      hazard.way > way - 0.4 &&
      hazard.way < way + sight &&
      errorFor(hazard.row) !== undefined,
  );
  let goal: number;
  let seconds = 0.8;
  if (next) {
    seconds = Math.max(0.25, (next.way - way) / speed);
    const row = ramp.hazards.filter((one) => one.row === next.row);
    const arrivesAt = step + seconds * stepsPerSecond;
    const best = findWayThrough(run, row, x + 0.4 * me.velocityX, arrivesAt);
    goal = best + (errorFor(next.row) ?? 0);
  } else {
    // Along the bend, somewhere around the middle.
    const aside = x - ramp.centerAt(way);
    const limit = 0.5 * ramp.halfWidth;
    goal =
      ramp.centerAt(way + speed * seconds) +
      Math.min(limit, Math.max(-limit, aside));
  }
  const wanted = (goal - x) / Math.min(0.75, Math.max(0.3, seconds));
  const missing = Math.min(5, Math.max(-5, wanted)) - me.velocityX;
  return Math.abs(missing) > 1.1 ? Math.sign(missing) : 0;
}

/** The closest place at which somebody gets past everything in a row. */
export function findWayThrough(
  { ramp }: TrayRun,
  row: readonly Hazard[],
  x: number,
  step: number,
): number {
  const way = row[0]?.way ?? 0;
  const middle = ramp.centerAt(way);
  const limit = ramp.halfWidth - trayRadius - 0.15;
  const costOf = (place: number) => {
    let cost = Math.abs(place - x);
    for (const hazard of row) {
      if (hazard.kind === "GAP") {
        const beyond = Math.abs(place - hazard.x) - hazard.halfWidth + 0.5;
        if (beyond > 0) cost += 20 + beyond;
        continue;
      }
      const isHam = hazard.kind === "HAM";
      const at = isHam ? findHam(hazard, step) : hazard.x;
      const half = isHam
        ? iceRamp.ham.radius
        : hazard.kind === "BLOCK"
          ? iceRamp.block
          : hazard.halfWidth;
      const deep = half + trayRadius + 0.3 - Math.abs(place - at);
      if (deep > 0) cost += 12 + 4 * deep;
    }
    return cost;
  };
  let best = middle;
  for (let place = -limit; place <= limit; place += 0.2) {
    if (costOf(middle + place) < costOf(best)) best = middle + place;
  }
  return best;
}
