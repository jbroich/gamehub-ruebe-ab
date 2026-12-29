import type { Pair } from "../../../shared/minigames/duel.ts";
import {
  beats,
  feint,
  type FeintExchange,
  type FeintMove,
} from "../../../shared/minigames/feint.ts";

/** What a fighter does from some moment on, until the next beat comes. */
export type Stunt = FeintMove | "HIT" | "GUARD" | "DOZE";

/** Times are since both moves became visible, in seconds of the scene. */
export interface Beat {
  readonly at: number;
  readonly stunt: Stunt;
}

/** A way to the other one and back, or away from them if it is negative. */
interface Leap {
  readonly from: number;
  readonly there: number;
  readonly until: number;
  readonly back: number;
  readonly meters: number;
}

/** Something lands, either in a face or on somebody who was prepared. */
export interface Impact {
  readonly at: number;
  /** The position of whoever it lands on. */
  readonly target: number;
  /** How many teeth fly. */
  readonly loss: number;
  readonly isBlocked: boolean;
}

export interface Part {
  readonly beats: readonly Beat[];
  readonly leaps: readonly Leap[];
}

/** An exchange as everybody gets to see it. */
export interface Choreography {
  readonly parts: Pair<Part>;
  readonly impacts: readonly Impact[];
}

/**
 * Everything below was timed for a fight that is over in no time. So much slower,
 * people see who did what even if they have never seen it before.
 */
export const sceneSpeed = 0.72;
/** From the first frame of a blow to its impact. */
const blowSeconds = 0.08;
const staggerSeconds = 0.42;
/** When the blow that decides an exchange lands, by the move that wins it. */
const blowsAt: Readonly<Record<FeintMove, number>> = {
  // Long enough to see that somebody was only pointing somewhere.
  STRIKE: 0.36,
  // First the fist has to meet the block.
  BLOCK: 0.7,
  // Whoever covers up needs a moment to look up again.
  FEINT: 0.6,
};
/** When a fist meets a block. */
const clangAt = 0.24;
/** When two fists meet two faces. */
const crossAt = 0.32;
/** So long, both keep their pose if nobody hits anybody. */
const awkwardSeconds = 1;

/** From one to the other, if only a fist is between them. */
const closestDistance = 1.24;
const wholeWay = 2 * feint.homeX - closestDistance;
/** Whoever loses more teeth flies further. */
const shortestFlight = 0.22;
const flightPerTooth = 0.16;

/** Turns two moves into a small scene, always the same for the same moves. */
export function choreograph({ moves, losses }: FeintExchange): Choreography {
  const [first, second] = moves;
  const isFirstHit = beats(second, first);
  const isSecondHit = beats(first, second);
  if (isFirstHit && isSecondHit) return crossBlows(losses);
  if (isSecondHit && first !== "NOTHING") {
    const [won, lost, impacts] = decide(first, second, 1, losses[1]);
    return { parts: [won, lost], impacts };
  }
  if (isFirstHit && second !== "NOTHING") {
    const [won, lost, impacts] = decide(second, first, 0, losses[0]);
    return { parts: [lost, won], impacts };
  }
  return { parts: [hold(first), hold(second)], impacts: [] };
}

/** @param target The position of whoever is hit. */
function decide(
  move: FeintMove,
  other: FeintMove | "NOTHING",
  target: number,
  loss: number,
): readonly [won: Part, lost: Part, impacts: readonly Impact[]] {
  const at = blowsAt[move];
  const flight = flyOff(at, loss);
  const staggering: readonly Beat[] = [
    { at, stunt: "HIT" },
    { at: at + staggerSeconds, stunt: "GUARD" },
  ];
  const hit: Impact = { at, target, loss, isBlocked: false };
  if (move === "BLOCK") {
    // The other one comes on their own and runs right into it.
    const won: Part = {
      beats: [
        { at: 0, stunt: "BLOCK" },
        { at: at - blowSeconds, stunt: "STRIKE" },
        { at: at + staggerSeconds, stunt: "GUARD" },
      ],
      leaps: [
        { from: clangAt, there: 0.34, until: 0.5, back: at, meters: -0.12 },
      ],
    };
    const lost: Part = {
      beats: [
        { at: 0, stunt: "GUARD" },
        { at: clangAt - blowSeconds, stunt: "STRIKE" },
        ...staggering,
      ],
      leaps: [
        {
          from: 0.04,
          there: clangAt,
          until: at,
          back: at + 0.24,
          meters: wholeWay,
        },
        flight,
      ],
    };
    const clang = { at: clangAt, target: 1 - target, loss: 0, isBlocked: true };
    return [won, lost, [clang, hit]];
  }
  const won: Part = {
    beats: [
      { at: 0, stunt: move === "FEINT" ? "FEINT" : "GUARD" },
      { at: at - blowSeconds, stunt: "STRIKE" },
      { at: at + staggerSeconds, stunt: "GUARD" },
    ],
    leaps: [
      {
        from: at - 0.2,
        there: at,
        until: at + 0.16,
        back: at + 0.6,
        meters: wholeWay,
      },
    ],
  };
  const lost: Part = {
    beats: [{ at: 0, stunt: poseOf(other) }, ...staggering],
    leaps: [flight],
  };
  return [won, lost, [hit]];
}

function crossBlows([first, second]: Pair<number>): Choreography {
  const hitAt = crossAt + 0.06;
  const play = (loss: number): Part => ({
    beats: [
      { at: 0, stunt: "GUARD" },
      { at: crossAt - blowSeconds, stunt: "STRIKE" },
      { at: hitAt, stunt: "HIT" },
      { at: hitAt + staggerSeconds, stunt: "GUARD" },
    ],
    leaps: [
      {
        from: 0.1,
        there: crossAt,
        until: hitAt,
        back: hitAt + 0.14,
        meters: wholeWay / 2,
      },
      flyOff(hitAt, loss),
    ],
  });
  return {
    parts: [play(first), play(second)],
    impacts: [
      { at: crossAt, target: 0, loss: first, isBlocked: false },
      { at: crossAt, target: 1, loss: second, isBlocked: false },
    ],
  };
}

function hold(move: FeintMove | "NOTHING"): Part {
  return {
    beats: [
      { at: 0, stunt: poseOf(move) },
      { at: awkwardSeconds, stunt: "GUARD" },
    ],
    leaps: [],
  };
}

function poseOf(move: FeintMove | "NOTHING"): Stunt {
  return move === "NOTHING" ? "DOZE" : move;
}

function flyOff(at: number, loss: number): Leap {
  const meters = -(shortestFlight + flightPerTooth * loss);
  return {
    from: at,
    there: at + 0.2,
    until: at + 0.3,
    back: at + 0.68,
    meters,
  };
}

/** What somebody does at this moment. */
export function findBeat({ beats }: Part, seconds: number): Beat {
  const latest = beats.findLast(({ at }) => at <= seconds) ?? beats[0];
  return latest ?? { at: 0, stunt: "GUARD" };
}

/** By how many meters somebody is closer to the other one than usual. */
export function findAdvance({ leaps }: Part, seconds: number): number {
  return leaps.reduce((sum, { from, there, until, back, meters }) => {
    const gone = ease((seconds - from) / (there - from));
    const returned = ease((seconds - until) / (back - until));
    return sum + meters * gone * (1 - returned);
  }, 0);
}

/** From 0 to 1, soft at both ends. */
function ease(share: number): number {
  const limited = Math.min(1, Math.max(0, share));
  return limited * limited * (3 - 2 * limited);
}
