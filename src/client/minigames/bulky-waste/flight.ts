import {
  bulkyWaste as rules,
  type Drop,
  findWindows,
  findYard,
  isJunk,
  type Loose,
} from "../../../shared/minigames/bulky-waste.ts";

/** Where the sills are, above the ground and behind the edge of the yard. */
export const sill = { height: 2.6, behind: 1.05 } as const;

export interface Pose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** In turns around itself. Always 0 on the ground, where it stands upright. */
  readonly spin: number;
  /** How much of the way is over, from 0 to 1. */
  readonly share: number;
}

/** Out of the window, over the yard, and then almost straight down. */
export function poseDrop(drop: Drop, step: number, figureCount: number): Pose {
  const { thrownAt, landsAt, x, z, window } = drop;
  const time = (step - thrownAt) / (landsAt - thrownAt);
  const share = Math.min(1, Math.max(0, time));
  const start = {
    x: findWindows(figureCount)[window] ?? 0,
    z: -findYard(figureCount).halfDepth - sill.behind,
  };
  const over = 1 - (1 - share) ** 2;
  const height = sill.height * (1 - share ** 3);
  const isHeavy = isJunk(drop.kind);
  return {
    x: start.x + (x - start.x) * over,
    y: height + (isHeavy ? 1.1 : 1.5) * Math.sin(Math.PI * share),
    z: start.z + (z - start.z) * over,
    spin: (1 - share) * (isHeavy ? 1 : 2),
    share,
  };
}

/**
 * How somebody throws, in steps since they appeared: they lift the thing above
 * their head, everybody sees who it is, and only then it leaves their hands.
 */
export const heave = { lifted: 4, letsGo: 10, caughtUp: 24, gone: 34 } as const;
/** Where the hands are that hold something, compared to the sill. */
export const hold = { up: 1.32, ahead: 0.62 } as const;

function shareBetween(step: number, from: number, until: number): number {
  const share = Math.min(1, Math.max(0, (step - from) / (until - from)));
  return share * share * (3 - 2 * share);
}

/**
 * Like `poseDrop`, but it stays in the hands of whoever throws it for a moment.
 * It catches up long before anybody has to know where it lands.
 */
export function poseThrow(drop: Drop, step: number, figureCount: number): Pose {
  const pose = poseDrop(drop, step, figureCount);
  const since = step - drop.thrownAt;
  const free = shareBetween(since, heave.letsGo, heave.caughtUp);
  if (free === 1) return pose;
  const start = poseDrop(drop, drop.thrownAt, figureCount);
  const lift = shareBetween(since, 0, heave.lifted);
  const held = {
    x: start.x,
    y: sill.height + hold.up * (0.45 + 0.55 * lift),
    z: start.z + hold.ahead * lift,
  };
  const mix = (from: number, to: number) => from + (to - from) * free;
  return {
    x: mix(held.x, pose.x),
    y: mix(held.y, pose.y),
    z: mix(held.z, pose.z),
    spin: mix(start.spin, pose.spin),
    share: pose.share,
  };
}

/** @param since How many steps ago it left the basket or the wardrobe. */
export function poseLoose({ from, x, z }: Loose, since: number): Pose {
  const share = Math.min(1, Math.max(0, since / rules.scatter.steps));
  return {
    x: from.x + (x - from.x) * share,
    y: 0.6 * (1 - share) + 5.2 * share * (1 - share),
    z: from.z + (z - from.z) * share,
    spin: (1 - share) * 1.5,
    share,
  };
}

/** Whether there is anything to be seen of something that was thrown. */
export function isVisible(drop: Drop, step: number): boolean {
  const { thrownAt, landsAt, kind, taken } = drop;
  if (step < thrownAt || taken) return false;
  return step < landsAt + (isJunk(kind) ? rules.restSteps : rules.graceSteps);
}
