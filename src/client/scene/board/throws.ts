import type { FigureName } from "../figures/cast.ts";

// When the dice leave whoever throws them, and when they touch the ground. The
// scene and the sounds follow the same numbers. How the figure moves meanwhile
// is in `figures/rolls`, in seconds instead of milliseconds.
//
// Nothing in here needs Three.js, or whoever only listens would have to load it.

export interface ThrowPlan {
  /** The strong moment: fists hit wood, a boot hits the dice. */
  readonly releaseMs: number;
  /** Every further die leaves so much later. */
  readonly betweenMs: number;
  readonly touchMs: number;
  /** From then on it lies still. In between, it has touched the ground twice. */
  readonly settleMs: number;
  /** How high its way leads above both ends, in meters. */
  readonly peak: number;
  /** How high it still jumps after that */
  readonly bounce: number;
  /** How much of its way it still has before it when it touches the ground. */
  readonly roll: number;
  /** In the air */
  readonly turns: number;
  /** How large it is when it leaves. Nobody carries dice of that size around. */
  readonly startSize: number;
  /** How far the picture jumps with the release, and when a die comes down. */
  readonly shake: readonly [release: number, touch: number];
}

export const throwPlans: Readonly<Record<FigureName, ThrowPlan>> = {
  KNARZ: {
    releaseMs: 460,
    betweenMs: 50,
    touchMs: 860,
    settleMs: 1150,
    peak: 1.9,
    bounce: 0.5,
    roll: 0.06,
    turns: 2,
    startSize: 0.8,
    shake: [0.11, 0.03],
  },
  ZUNDER: {
    releaseMs: 480,
    betweenMs: 110,
    touchMs: 720,
    settleMs: 1080,
    peak: 0.12,
    bounce: 0.62,
    roll: 0.3,
    turns: 1.5,
    startSize: 0.25,
    shake: [0.05, 0.03],
  },
  BARON: {
    releaseMs: 500,
    betweenMs: 70,
    touchMs: 880,
    settleMs: 1160,
    peak: 0.9,
    bounce: 0.34,
    roll: 0.2,
    turns: 2,
    startSize: 0.34,
    shake: [0, 0.02],
  },
  SPLITTER: {
    releaseMs: 460,
    betweenMs: 40,
    touchMs: 960,
    settleMs: 1190,
    peak: 3.6,
    bounce: 0.42,
    roll: 0.08,
    turns: 4,
    startSize: 1,
    shake: [0.04, 0.09],
  },
  LOCKE: {
    releaseMs: 480,
    betweenMs: 150,
    touchMs: 740,
    settleMs: 1030,
    peak: 0.05,
    bounce: 0.36,
    roll: 0.2,
    turns: 0.5,
    startSize: 0.35,
    shake: [0, 0.035],
  },
  KOLBEN: {
    releaseMs: 460,
    betweenMs: 90,
    touchMs: 860,
    settleMs: 1130,
    peak: 1.3,
    bounce: 0.5,
    roll: 0.25,
    turns: 3,
    startSize: 0.2,
    shake: [0.06, 0.03],
  },
};

/** Before Knarz can break a crate, somebody has to put one there. */
export const crateLandsMs = 150;

/** How much of the time on the ground the first jump takes. */
const firstBounce = 0.6;

/** Whenever one of the dice touches the ground, in milliseconds of the event. */
export function touchesOf(plan: ThrowPlan, index: number): number[] {
  const { touchMs, settleMs, betweenMs } = plan;
  const later = index * betweenMs;
  return [0, firstBounce, 1].map(
    (share) => later + touchMs + share * (settleMs - touchMs),
  );
}

/** So long the dice shine after they have come to rest, before they rise. */
export const shineMs = 170;
/** After that, whoever chooses gets to see them from close up. */
export const riseMs = 220;

/** @returns when the last one of so many dice lies there. */
export function settleMsOf(plan: ThrowPlan, count: number): number {
  return plan.settleMs + Math.max(0, count - 1) * plan.betweenMs;
}

/** How far a thrown die is on its way. */
export interface Flight {
  /** Over the ground, from 0, where it came from, to 1, where it stays */
  along: number;
  /** The same for its way down, which is over with the first touch */
  down: number;
  /** In meters, above the straight way */
  height: number;
  /** What it still has to turn, as an angle. Flat whenever it touches. */
  turn: number;
  /** From 0, as large as at the start, to 1, as large as it is */
  growth: number;
}

const quarter = Math.PI / 2;

/** `age` is counted from the moment in which the throw was announced. */
export function flyAlong(
  target: Flight,
  plan: ThrowPlan,
  index: number,
  age: number,
): Flight {
  const { peak, bounce, roll, turns, releaseMs, betweenMs } = plan;
  const [touch = 0, second = 0, settle = 0] = touchesOf(plan, index);
  const leftAt = releaseMs + index * betweenMs;
  const shareOf = (from: number, to: number) =>
    Math.min(1, Math.max(0, (age - from) / (to - from)));
  const arc = (share: number) => 4 * share * (1 - share);
  const flight = shareOf(leftAt, touch);
  const first = shareOf(touch, second);
  const last = shareOf(second, settle);
  // Three legs: the throw itself, a jump, and the last quarter onto its side.
  target.along = (1 - roll) * flight + roll * (0.7 * first + 0.3 * last);
  target.down = flight;
  target.height = arc(flight) * peak + arc(first) * bounce + arc(last) * 0.2;
  target.turn =
    (1 - flight) * Math.round(turns * 4) * quarter +
    (1 - first) * quarter +
    (1 - last) * quarter;
  const grown = Math.min(1, flight / 0.35);
  target.growth = grown * grown * (3 - 2 * grown);
  return target;
}

/** What somebody makes of the numbers. */
export type Verdict = "HIGH" | "LOW" | "DOUBLE" | "FAIR";

export function judge(dice: readonly number[]): Verdict {
  // Only the best one matters, because nobody has to take the others.
  if (dice.length > 1 && new Set(dice).size === 1) return "DOUBLE";
  const best = Math.max(...dice);
  return best === 6 ? "HIGH" : best <= 3 ? "LOW" : "FAIR";
}

/** The first moment in which somebody can know the numbers. */
export function reactionMsOf(plan: ThrowPlan, count: number): number {
  return settleMsOf(plan, count) + 40;
}
