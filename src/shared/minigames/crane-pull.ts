// Kranziehen: two teams each haul a crate up a crane. A pile driver between them
// strikes the beat, faster and faster. Whoever pulls exactly when it hits lifts
// the crate, and all of a team at once lift far more than one after the other.
// Whoever pulls at any other time stumbles and lets it slip.
//
// How a slow connection stays fair
//
// The pile driver is shown in the step that a page has seen of the others, and
// every input says which one that was when the key went down, with fractions. So
// everybody is compared with the blow on their own screen. A blow is only judged
// once all pages have seen enough of it.
//
// What a page can learn: every blow is announced when the hammer begins to rise,
// a moment before its sign says whether it will get stuck. Nobody learns earlier
// than that what comes next. The beat itself is no secret, so what remains
// cheatable is a program that presses the key instead of a person.

import {
  createPawn,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import type { Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { Sight } from "./sight.ts";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const cranePull = {
  /** How high a crate has to get. Whoever is there first wins at once. */
  top: 5,
  start: 0.4,
  /** After that, the higher crate wins. */
  duration: 40 * stepsPerSecond,
  /** Before the first blow. Enough to see how the hammer moves. */
  prelude: 1.6 * stepsPerSecond,
  /** Between two blows, at the beginning and in the end. */
  slowest: 1.05 * stepsPerSecond,
  fastest: 0.56 * stepsPerSecond,
  /** After so many blows, it does not get any faster. */
  speedUpBeats: 42,
  /** So long the hammer falls. The rest of the time it rises. */
  fall: 0.3 * stepsPerSecond,
  /** A pull may come this much too early or too late. */
  tolerance: 0.18 * stepsPerSecond,
  /** How often the hammer gets stuck, but never at the beginning. */
  stuckShare: 0.26,
  firstStuck: 5,
  /** What a whole team lifts that hits the blow exactly. */
  lift: 0.28,
  /** What is left of it if everybody only just makes it. */
  leastShare: 0.35,
  /** What a crate loses if the whole team misses the blow. */
  sag: 0.05,
  /** What it loses if the whole team pulls at the wrong time. */
  slip: 0.17,
  /** So long, whoever stumbles cannot pull again. */
  stumbleSteps: 14,
  /**
   * Both for whoever pulls although the hammer is stuck. Much worse, and the
   * next blow is lost as well. Otherwise a team in perfect rhythm could simply
   * ignore the sign.
   */
  stuckSlip: 0.6,
  stuckStumbleSteps: 36,
  /** How long a pull lasts, for everybody who looks at it. */
  pullSteps: 12,
  /** Where they stand: closest to the crane, and from one to the next. */
  firstX: 2.95,
  distance: 1.4,
  z: 0.7,
} as const;

export const teamCount = 2;

/** One blow of the pile driver. */
export interface Beat {
  /** When it hits, with fractions. */
  at: number;
  /** When it began to rise. */
  from: number;
  /** It hangs in the air, and nobody must pull. */
  isStuck: boolean;
}

/** How somebody did in the last blow. Positive steps are too late. */
export type Timing = number | "MISSED" | "SLIPPED";

export interface Verdict {
  /** When the crates move. */
  step: number;
  /** How high both crates are from now on. */
  heights: readonly [number, number];
  /** By position. Only of those that this is about. */
  timings: Readonly<Record<number, Timing>>;
}

export interface CranePullDetails {
  figureCount: number;
  /** The last blows and the next one, never any later one. */
  beats: readonly Beat[];
  /** Only the latest ones. */
  verdicts: readonly Verdict[];
}

/** Longer than any page is behind. */
const rememberedBeats = 4;
const rememberedVerdicts = 14;

export function teamOf(position: number, figureCount: number): 0 | 1 {
  return position < figureCount / teamCount ? 0 : 1;
}

/**
 * Everybody stands below a rope of their own and looks into the camera, from
 * left to right in the order of their cards.
 */
export function createCranePawns(figureCount: number): Pawn[] {
  const { firstX, distance, z } = cranePull;
  const teamSize = figureCount / teamCount;
  return Array.from({ length: figureCount }, (_, position) => {
    const isLeft = teamOf(position, figureCount) === 0;
    // Counted from the crane outwards.
    const place = isLeft ? teamSize - 1 - position : position - teamSize;
    return createPawn((isLeft ? -1 : 1) * (firstX + place * distance), z);
  });
}

/** There is only one thing to do, so every key of the game does it. */
export function isPulling({ jump, shove }: Input): boolean {
  return jump || shove;
}

/** Everybody stays where they are and pulls. Pages run it as well. */
export const moveAtCrane: MovePawns = (pawns, inputs) =>
  pawns.map((pawn, position) => {
    const input = inputs[position];
    const wantsToPull = input !== undefined && isPulling(input);
    const isReady = pawn.shoveCoolDownSteps === 0 && pawn.staggerSteps === 0;
    return {
      ...pawn,
      staggerSteps: Math.max(0, pawn.staggerSteps - 1),
      // Holding the key keeps the last step from passing, so that it must be
      // released before the next pull.
      shoveCoolDownSteps:
        wantsToPull && isReady
          ? cranePull.pullSteps
          : Math.max(wantsToPull ? 1 : 0, pawn.shoveCoolDownSteps - 1),
    };
  });

/** The crates as they are for whoever has seen everything up to this step. */
export function findHeights(
  verdicts: readonly Verdict[],
  seenStep = Infinity,
): readonly [number, number] {
  const latest = verdicts.findLast(({ step }) => step <= seenStep);
  const { start } = cranePull;
  return latest?.heights ?? [start, start];
}

/** How long the hammer needs from one blow to the next one. */
function findInterval(beat: number): number {
  const { slowest, fastest, speedUpBeats } = cranePull;
  const share = Math.min(1, beat / speedUpBeats);
  return slowest + (fastest - slowest) * share;
}

export function createCranePullRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: CranePullDetails } {
  if (figureCount % teamCount !== 0) {
    throw new RangeError("Both teams need equally many figures");
  }
  const judge = new Judge(figureCount, random);
  let isOver = false;
  return {
    pawns: createCranePawns(figureCount),
    get details() {
      return { figureCount, beats: judge.beats, verdicts: judge.verdicts };
    },
    step(pawns, inputs, step) {
      const moved = moveAtCrane(pawns, inputs, step);
      if (isOver) return moved;
      const stumbles = judge.watch(pawns, inputs, step);
      const heights = findHeights(judge.verdicts);
      isOver =
        Math.max(...heights) >= cranePull.top || step >= cranePull.duration;
      return moved.map((pawn, position) => {
        const staggerSteps = stumbles.get(position);
        return staggerSteps === undefined ? pawn : { ...pawn, staggerSteps };
      });
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const [left, right] = findHeights(judge.verdicts);
      const everybody = Array.from({ length: figureCount }, (_, at) => at);
      const [first, second] = [0, 1].map((team) =>
        everybody.filter((position) => teamOf(position, figureCount) === team),
      ) as [number[], number[]];
      if (left === right) return [everybody];
      return left > right ? [first, second] : [second, first];
    },
  };
}

/** Lets the hammer strike and compares everybody with it. */
class Judge {
  beats: readonly Beat[] = [];
  verdicts: readonly Verdict[] = [];
  readonly #figureCount: number;
  readonly #random: Random;
  /** How many blows began so far. */
  #beatCount = 0;
  /** Blows that somebody may still have to see, the first one comes first. */
  #open: { beat: Beat; pulls: Map<number, number> }[] = [];
  readonly #sight: Sight;
  /** Until when somebody cannot pull. */
  readonly #stumblesUntil: number[];

  constructor(figureCount: number, random: Random) {
    this.#figureCount = figureCount;
    this.#random = random;
    this.#sight = new Sight(figureCount);
    this.#stumblesUntil = Array.from({ length: figureCount }, () => 0);
    this.#raiseHammer(0);
  }

  /** Has to be called for every step. Returns who stumbles now, and how long. */
  watch(
    pawns: readonly Pawn[],
    inputs: readonly Input[],
    step: number,
  ): ReadonlyMap<number, number> {
    const latest = this.beats.at(-1);
    if (latest && step >= latest.at) this.#raiseHammer(latest.at);
    this.#sight.update(inputs, step);
    const { stumbleSteps, stuckStumbleSteps, slip, stuckSlip } = cranePull;
    const stumbles = new Map<number, number>();
    const losses = [0, 0];
    for (const [position, pawn] of pawns.entries()) {
      const input = inputs[position];
      const isNew =
        input !== undefined &&
        isPulling(input) &&
        pawn.shoveCoolDownSteps === 0 &&
        step > (this.#stumblesUntil[position] ?? 0);
      const seen = this.#sight.of(position);
      if (!isNew) continue;
      const pull = this.#judgePull(position, seen);
      if (pull === "HIT") continue;
      const isStuck = pull === "STUCK";
      const steps = isStuck ? stuckStumbleSteps : stumbleSteps;
      const team = teamOf(position, this.#figureCount);
      stumbles.set(position, steps);
      this.#stumblesUntil[position] = step + steps;
      losses[team] = (losses[team] ?? 0) - (isStuck ? stuckSlip : slip);
    }
    if (stumbles.size > 0) this.#slip([...stumbles.keys()], losses, step);
    this.#judgeBlows(step);
    return stumbles;
  }

  #raiseHammer(from: number): void {
    const { prelude, stuckShare, firstStuck } = cranePull;
    const beat = this.#beatCount++;
    const at =
      beat === 0
        ? prelude
        : Math.round((from + findInterval(beat)) * 100) / 100;
    const wasStuck = this.beats.at(-1)?.isStuck ?? false;
    const isStuck =
      beat >= firstStuck && !wasStuck && this.#random() < stuckShare;
    const next: Beat = { at, from, isStuck };
    this.beats = [...this.beats, next].slice(-rememberedBeats);
    this.#open.push({ beat: next, pulls: new Map() });
  }

  #judgePull(position: number, seen: number): "HIT" | "STUCK" | "MISS" {
    const { tolerance } = cranePull;
    const blow = this.#open.find(
      ({ beat }) => Math.abs(beat.at - seen) <= tolerance,
    );
    if (!blow || blow.pulls.has(position)) return "MISS";
    if (blow.beat.isStuck) return "STUCK";
    // Nobody can see more than that, and every page has to be told.
    blow.pulls.set(position, Math.round((seen - blow.beat.at) * 10) / 10);
    return "HIT";
  }

  #judgeBlows(step: number): void {
    const { tolerance, lift, leastShare, sag } = cranePull;
    const everybodySaw = this.#sight.latest;
    for (;;) {
      const [blow] = this.#open;
      if (!blow || everybodySaw <= blow.beat.at + tolerance) return;
      this.#open.shift();
      if (blow.beat.isStuck) continue;
      const timings: Record<number, Timing> = {};
      const gains = [0, 1].map((team) => {
        const members = [...this.#stumblesUntil.keys()].filter(
          (position) => teamOf(position, this.#figureCount) === team,
        );
        const misses: number[] = [];
        for (const position of members) {
          const offset = blow.pulls.get(position);
          timings[position] = offset ?? "MISSED";
          if (offset !== undefined) misses.push(Math.abs(offset) / tolerance);
        }
        if (misses.length === 0) return -sag;
        const share = misses.length / members.length;
        const average =
          misses.reduce((sum, miss) => sum + miss, 0) / misses.length;
        const precision = leastShare + (1 - leastShare) * (1 - average);
        // Half a team is much less than half as strong.
        return lift * share ** 2 * precision;
      });
      this.#moveCrates(gains, timings, step);
    }
  }

  /** @param losses What each team would lose if it had a single member. */
  #slip(
    stumbling: readonly number[],
    losses: readonly number[],
    step: number,
  ): void {
    const teamSize = this.#figureCount / teamCount;
    const timings: Record<number, Timing> = {};
    for (const position of stumbling) timings[position] = "SLIPPED";
    const changes = losses.map((loss) => loss / teamSize);
    this.#moveCrates(changes, timings, step);
  }

  #moveCrates(
    changes: readonly number[],
    timings: Record<number, Timing>,
    step: number,
  ): void {
    const { start } = cranePull;
    const [left, right] = findHeights(this.verdicts).map((height, team) => {
      const next = height + (changes[team] ?? 0);
      // Even above the top, because both may get there with the same blow.
      return Math.round(Math.max(start, next) * 1000) / 1000;
    }) as [number, number];
    const verdict: Verdict = { step, heights: [left, right], timings };
    this.verdicts = [...this.verdicts, verdict].slice(-rememberedVerdicts);
  }
}
