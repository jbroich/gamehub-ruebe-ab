import { type Beat, cranePull } from "../../../shared/minigames/crane-pull.ts";

/** Where the hammer is, and what it has to say. */
export interface Hammer {
  /** From 0, on the ground, to 1, all the way up. */
  readonly height: number;
  /** It will not come down this time. */
  readonly isStuck: boolean;
  /** Steps since the last real blow, or Infinity. */
  readonly sinceBlow: number;
}

/** So long after a blow, its sign still counts for whoever comes late. */
const signSteps = 7;
/** How far a stuck hammer gets before it is caught. */
const stuckDrop = 0.12;

/**
 * Both pictures show the same hammer. It rises slowly and falls in always the
 * same time, so that everybody can see the blow coming, even without any sound.
 */
export function findHammer(beats: readonly Beat[], seenStep: number): Hammer {
  const index = beats.findLastIndex(({ from }) => from <= seenStep);
  const beat = beats[Math.max(0, index)];
  if (!beat) return { height: 0, isStuck: false, sinceBlow: Infinity };
  const before = beats[index - 1];
  const { fall } = cranePull;
  // Whoever hangs up there already does not have to rise again.
  const start = before?.isStuck ? 1 - stuckDrop : 0;
  const falls = beat.at - fall;
  const blow = beats.findLast(({ at, isStuck }) => !isStuck && at <= seenStep);
  const sinceBlow = blow ? seenStep - blow.at : Infinity;
  const isFresh = seenStep < beat.from + signSteps;
  const isStuck = isFresh ? (before?.isStuck ?? false) : beat.isStuck;
  if (seenStep < falls) {
    const share = Math.max(0, (seenStep - beat.from) / (falls - beat.from));
    // It lies on the ground for a moment, until the chain gets hold of it.
    const height = start + (1 - start) * share * share * (3 - 2 * share);
    return { height, isStuck, sinceBlow };
  }
  const share = Math.min(1, (seenStep - falls) / fall);
  const drop = share ** 2;
  const height = beat.isStuck
    ? 1 - stuckDrop * Math.min(1, drop * 9)
    : 1 - drop;
  return { height, isStuck, sinceBlow };
}
