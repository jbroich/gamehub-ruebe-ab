// Zwiebeltränen: an onion is cut between two who stare at each other. Whoever still
// has their eyes open when the knife comes down gets it right into them. So both
// have to close them before that, but whoever does so first is the coward. Either
// way, that is a tear, and with the third one somebody cries.
//
// Everybody sees exactly when the knife comes, and whether the other one still
// stares. So nobody has to guess, all that is left is how long they dare.
//
// What counts is what was on the screen when a key went down, with fractions of a
// step. So a slow connection makes nobody a coward, and nobody late.

import { createPawn, round, stepsPerSecond } from "../movement.ts";
import type { Input } from "../movement.ts";
import { drawInteger, type Random } from "../random.ts";
import { findLeader, type Pair, rankPair } from "./duel.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { Sight } from "./sight.ts";

/** Every number of the rules. Times are in steps. */
export const onionTears = {
  /** With so many of them, somebody has lost. */
  mostTears: 3,
  /** The first slice does not count, so that everybody finds the key. */
  practiceCount: 1,
  /** Before the ring begins to close, both look at each other for so long. */
  stare: { shortest: 0.8 * stepsPerSecond, longest: 1.6 * stepsPerSecond },
  /**
   * The ring closes in so many steps, and then the knife is down. Every slice has
   * a pace of its own, or it would be the same press again and again. By the
   * number of the slice: at first they are slow, and then nobody knows.
   */
  rings: [
    { shortest: 1.9 * stepsPerSecond, longest: 2.4 * stepsPerSecond },
    { shortest: 1.4 * stepsPerSecond, longest: 2.4 * stepsPerSecond },
    { shortest: 1 * stepsPerSecond, longest: 2.4 * stepsPerSecond },
  ],
  practiceRing: 2.4 * stepsPerSecond,
  /** Whoever is only so much too late was still in time, as far as they saw. */
  tolerance: 2,
  /** So close, nobody was braver than the other one. */
  shared: 0.6,
  /** Nobody waits longer than that for somebody with a bad connection. */
  longestDelay: 1 * stepsPerSecond,
  /** To compare both, before the next slice. */
  showSteps: 2.4 * stepsPerSecond,
  /** The last tears have to fall before the ranking covers them. */
  finaleSteps: 2.4 * stepsPerSecond,
  /**
   * Two who are always equal have to come to an end. Then fewer tears win, and if
   * that does not help either, it is a lot.
   */
  mostSlices: 9,
  /** So far from the middle, both stand. */
  homeX: 0.9,
  /** Next to the front of the table, or it would hide the lower faces. */
  homeZ: 0.3,
} as const;

/**
 * How somebody got through a slice: with a tear, because they were too late or
 * the first one to close their eyes, or without one.
 */
export type Ending = "LATE" | "COWARD" | "BRAVE";

/** When a slice is cut, with everything that announces it. */
export interface Cut {
  /** From this step on, everybody may close their eyes. */
  readonly opensAt: number;
  /** The ring begins to close, */
  readonly ringAt: number;
  /** and here it is closed, and the knife is down. */
  readonly cutAt: number;
}

export interface Slice extends Cut {
  /** When all of this was decided. */
  readonly step: number;
  /** What both saw when they closed their eyes, or -1 if they never did. */
  readonly closedAt: Pair<number>;
  readonly endings: Pair<Ending>;
  readonly isPractice: boolean;
}

export interface OnionTearsDetails {
  /** So many slices come first and do not count. */
  readonly practiceCount: number;
  /** The next slice. */
  readonly cut: Cut;
  /** Both see each other, so both know who has closed their eyes. */
  readonly closedAt: Pair<number>;
  readonly log: readonly Slice[];
  /** Once it is decided. */
  readonly winner?: 0 | 1;
}

export interface OnionTearsRules extends MinigameRules {
  readonly details: OnionTearsDetails;
}

/** The first one stands on the left, like its card on the page. */
export function createOnionTearsPawns() {
  return [-1, 1].map((side) => ({
    ...createPawn(side * onionTears.homeX, onionTears.homeZ),
    facingX: -side,
    facingZ: 0,
  }));
}

/**
 * How many tears both have shed after every slice up to this step. If both would
 * shed their last one at the same time, nobody does.
 */
export function countTears(
  log: readonly Slice[],
  seenStep = Infinity,
): Pair<number> {
  const last = onionTears.mostTears;
  let tears: Pair<number> = [0, 0];
  for (const { isPractice, step, endings } of log) {
    if (isPractice || step > seenStep) continue;
    const [first, second] = tears;
    const next: Pair<number> = [
      first + (endings[0] === "BRAVE" ? 0 : 1),
      second + (endings[1] === "BRAVE" ? 0 : 1),
    ];
    if (next[0] < last || next[1] < last) tears = next;
  }
  return tears;
}

/**
 * How long before the knife somebody closed their eyes, in steps. Undefined if
 * that was too late, or never.
 */
export function findMargin(
  { cutAt, closedAt }: Pick<Slice, "cutAt" | "closedAt">,
  position: 0 | 1,
): number | undefined {
  const at = closedAt[position];
  if (at < 0 || at > cutAt + onionTears.tolerance) return undefined;
  return Math.max(0, cutAt - at);
}

export function judgeSlice(
  slice: Pick<Slice, "cutAt" | "closedAt">,
): Pair<Ending> {
  const judge = (own?: number, other?: number): Ending => {
    if (own === undefined) return "LATE";
    // It takes nothing to be braver than somebody with onion in their eyes.
    if (other === undefined) return "BRAVE";
    return own > other + onionTears.shared ? "COWARD" : "BRAVE";
  };
  const [first, second] = [findMargin(slice, 0), findMargin(slice, 1)];
  return [judge(first, second), judge(second, first)];
}

const staring: Pair<number> = [-1, -1];

/** @param practiceCount Examples have no time for slices that do not count. */
export function createOnionTearsRules(
  { figureCount, random }: MinigameStart,
  practiceCount: number = onionTears.practiceCount,
): OnionTearsRules {
  if (figureCount !== 2) throw new RangeError("Two figures stare");
  const sight = new Sight(figureCount);
  let log: readonly Slice[] = [];
  let cut = planCut(1, -practiceCount, random);
  let closedAt = staring;
  /** Holding the key down is no way to be brave. */
  let isDown: readonly boolean[] = [false, false];
  /** When the ranking may come, once it is decided. */
  let endsAt = Infinity;
  let isOver = false;
  let winner: 0 | 1 | undefined;

  function findWinner(): 0 | 1 | undefined {
    const [first, second] = countTears(log);
    const isCrying = Math.max(first, second) >= onionTears.mostTears;
    if (!isCrying && log.length < onionTears.mostSlices) return undefined;
    // Here, less is more.
    const leader = findLeader([second, first]);
    return leader ?? (drawInteger(random, 0, 1) === 0 ? 0 : 1);
  }

  function finish(step: number): void {
    const isPractice = log.length < practiceCount;
    const endings = judgeSlice({ ...cut, closedAt });
    log = [...log, { ...cut, step, closedAt, endings, isPractice }];
    winner = findWinner();
    if (winner !== undefined) endsAt = step + onionTears.finaleSteps;
    const opensAt = step + onionTears.showSteps;
    cut = planCut(opensAt, log.length - practiceCount, random);
    closedAt = staring;
  }

  /** Whether nobody can still have closed their eyes in time. */
  function isSettled(step: number): boolean {
    const latest = cut.cutAt + onionTears.tolerance;
    if (step <= latest) return false;
    return sight.latest > latest || step > latest + onionTears.longestDelay;
  }

  return {
    pawns: createOnionTearsPawns(),
    get details() {
      const isDecided = winner !== undefined;
      return {
        practiceCount,
        cut,
        closedAt,
        log,
        ...(isDecided && { winner }),
      };
    },
    // The pawns never move, only their eyelids do.
    step(pawns, inputs, step) {
      if (step >= endsAt) isOver = true;
      const wasDown = isDown;
      isDown = inputs.map(closesEyes);
      sight.update(inputs, step);
      if (endsAt < Infinity) return [...pawns];
      const close = (position: 0 | 1): number => {
        const before = closedAt[position];
        if (before >= 0 || !isDown[position] || wasDown[position]) {
          return before;
        }
        const seenStep = inputs[position]?.seenStep ?? step;
        // Whoever still looks at the slice before cannot mean this one.
        return seenStep < cut.opensAt ? before : round(seenStep);
      };
      closedAt = [close(0), close(1)];
      if (isSettled(step)) finish(step);
      return [...pawns];
    },
    get isOver() {
      return isOver;
    },
    rank() {
      return rankPair(winner);
    },
  };
}

export function closesEyes({ jump }: Input): boolean {
  return jump;
}

/** @param number Of the slice. Those below 0 are only for practice. */
function planCut(opensAt: number, number: number, random: Random): Cut {
  const { stare, rings, practiceRing } = onionTears;
  const ring = rings[number] ?? rings[rings.length - 1];
  const draw = (span?: { shortest: number; longest: number }) => {
    const { shortest, longest } = span ?? { shortest: 0, longest: 0 };
    return Math.round(shortest + random() * (longest - shortest));
  };
  const start = Math.round(opensAt);
  const ringAt = start + draw(stare);
  const cutAt = ringAt + (number < 0 ? practiceRing : draw(ring));
  return { opensAt: start, ringAt, cutAt };
}
