// Marktglocke: two figures wait for the bell of the market. Whoever strikes first
// once it rings gets a point. But a pan and a horn make noise as well, and whoever
// strikes without the bell loses the round. The first round is slow and simple,
// and the closer somebody is to winning, the more noise there is.
//
// How two reactions are compared fairly
//
// Everybody sees a signal later than the server, and whoever has a slow connection
// even later. So the server does not ask whose input arrived first, but how long
// after the signal became visible the key went down: every input says which step
// was on the screen in that moment, and signals appear in exactly that step. A
// round is only decided once both pages have said that they have seen that much.
//
// What a page can learn: a signal is only sent in the step in which it appears.
// Neither `details` nor any seed say what comes next, or when.
//
// What remains cheatable:
// - A program that presses the key instead of a person. It could react to the
//   message, before anything is to be seen. Nobody gets below `fastestReaction`,
//   because whoever is faster has guessed.
// - A page that lies about what it has seen. `Eyesight` on the server only
//   believes what fits its earlier inputs and the round trip that the browser
//   itself answers. That leaves up to two tenths of a second for a page that
//   pretends to see everything late, or that holds its messages back.
// - Dice and signals come from the same generator with 32 bits. Whoever tries out
//   all of its states and compares them with the dice could predict everything.
//
// What is not made up for: a slow computer that draws 20 pictures per second sees
// a signal up to a twentieth of a second late. And on a connection that often
// falters, the measured time is off by up to three hundredths of a second, in both
// directions.

import {
  createPawn,
  movePawns,
  shoveCoolDown,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawFrom, drawInteger, type Random } from "../random.ts";
import {
  duelPace,
  findLeader,
  isDecisive,
  type Pair,
  rankPair,
} from "./duel.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const marketBell = {
  pointsToWin: 3,
  /** If nobody strikes that often, nobody will. */
  mostNaps: 2,
  /** If both keep falling for everything, somebody has to end it. */
  mostRounds: 9,
  /** So far from the middle, both wait. A shove reaches less than that. */
  homeX: 1.02,
  /** As on the running track: whoever is faster than this has guessed. */
  fastestReaction: 0.1 * stepsPerSecond,
  /** After that, nobody strikes anymore. */
  longestReaction: 1.8 * stepsPerSecond,
  /** Whoever falls for the same thing so much later was no better. */
  sharedMistake: 0.27 * stepsPerSecond,
  /** Before the first signal of a round. */
  silence: { least: 1.4 * stepsPerSecond, most: 2.8 * stepsPerSecond },
  /** From one signal to the next one. Everybody has to recognize it before. */
  gap: { least: 1.4 * stepsPerSecond, most: 2.3 * stepsPerSecond },
  /** How many false signals a round may have. Drawn from these lists. */
  fakeCounts: {
    /** Everybody hears the pan or the horn once before it gets serious. */
    first: [1],
    usual: [0, 1, 1, 2],
    /** Once the next point can end it. */
    decisive: [1, 2, 2, 3],
  },
  /** To see who got hit and why, and to get back up. */
  breakLength: duelPace.breakSteps,
  /** The last blow has to land before the ranking covers it. */
  finaleLength: duelPace.finaleSteps,
  /** How fast whoever is hit flies off, and how fast the other one follows. */
  blowSpeed: 6.5,
  lungeSpeed: 3.5,
  staggerSteps: 20,
} as const;

/** What can be heard. Only the bell counts. */
export type Signal = "BELL" | "PAN" | "HORN";
export const fakes = ["PAN", "HORN"] as const satisfies readonly Signal[];

export type RoundResult =
  /** Struck first after the bell. */
  | { reason: "FASTER"; winner: number; milliseconds: number }
  /** The other one struck without the bell. */
  | { reason: "FOOLED"; winner: number }
  /** Nobody was better until the end, and somebody has to win. */
  | { reason: "LOT"; winner: number }
  /** Nobody gets a point for these. */
  | { reason: "BOTH_FOOLED" | "TIE" | "ASLEEP" };

/** What happened, and in which step. Pages show it as soon as they show that. */
export type MarketBellEvent =
  { step: number; signal: Signal } | ({ step: number } & RoundResult);

export interface MarketBellDetails {
  /** Everything so far, in this order. Never anything that is still to come. */
  log: readonly MarketBellEvent[];
}

const stage: Arena = { halfWidth: 6, halfDepth: 2, edge: "WALL" };

/** The first one waits on the left, like its card on the page. */
function findHomeX(position: number): number {
  return (position === 0 ? -1 : 1) * marketBell.homeX;
}

export function createMarketBellPawns(): Pawn[] {
  return [0, 1].map((position) => {
    const x = findHomeX(position);
    return { ...createPawn(x, 0), facingX: -Math.sign(x), facingZ: 0 };
  });
}

/** There is only one thing to do, so every key of the game does it. */
export function isStriking({ jump, shove }: Input): boolean {
  return jump || shove;
}

/**
 * Lets both swing whenever they want and brings them back to their places. Who
 * gets hit follows from more than that, so only the server knows.
 */
export const moveAtMarketBell: MovePawns = (pawns, inputs) => {
  const wishes = pawns.map((pawn, position): Input => {
    const input = inputs[position];
    const missing = findHomeX(position) - pawn.x;
    return {
      // Slower and slower, so that nobody runs past it.
      x: Math.abs(missing) < 0.03 ? 0 : clamp(2.5 * missing, -1, 1),
      z: 0,
      jump: false,
      shove: input !== undefined && isStriking(input),
    };
  });
  return movePawns(pawns, wishes, stage).map((pawn, position) => ({
    ...pawn,
    // They never take their eyes off each other.
    facingX: -Math.sign(findHomeX(position)),
    facingZ: 0,
  }));
};

/** The points as they are for whoever has seen everything up to this step. */
export function countPoints(
  log: readonly MarketBellEvent[],
  seenStep = Infinity,
): Pair<number> {
  const points: [number, number] = [0, 0];
  for (const event of log) {
    if (!("winner" in event) || event.step > seenStep) continue;
    points[event.winner === 0 ? 0 : 1]++;
  }
  return points;
}

interface PlannedSignal {
  signal: Signal;
  step: number;
}

export function createMarketBellRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: MarketBellDetails } {
  if (figureCount !== 2) throw new RangeError("Two figures wait for the bell");
  const umpire = new Umpire(random);
  return {
    pawns: createMarketBellPawns(),
    get details() {
      return { log: umpire.log };
    },
    step(pawns, inputs, step) {
      const moved = moveAtMarketBell(pawns, inputs, step);
      const result = umpire.watch(inputs, step);
      return result ? strike(moved, result) : moved;
    },
    get isOver() {
      return umpire.isOver;
    },
    rank() {
      return rankPair(findLeader(countPoints(umpire.log)));
    },
  };
}

/** Lets the signals sound, and decides every round. */
class Umpire {
  log: readonly MarketBellEvent[] = [];
  isOver = false;
  readonly #random: Random;
  /** What comes next. Nobody but the server knows. */
  #plan: PlannedSignal[];
  /** Strikes before that belong to nothing. */
  #opensAt = 0;
  /** When the bell of this round rang. */
  #bell: number | undefined;
  #roundCount = 1;
  #napCount = 0;
  /** When the ranking may come, once it is decided. */
  #endsAt = Infinity;
  /** Which step both had on their screens when they struck in this round. */
  #strikes: [number | undefined, number | undefined] = [undefined, undefined];
  /** Up to which step both have seen everything. */
  readonly #seen: [number, number] = [0, 0];
  readonly #wasStriking: [boolean, boolean] = [false, false];

  constructor(random: Random) {
    this.#random = random;
    this.#plan = this.#planRound(0);
  }

  /** Has to be called for every step. Returns the result if a round just ended. */
  watch(inputs: readonly Input[], step: number): RoundResult | undefined {
    if (step >= this.#endsAt) this.isOver = true;
    for (const position of [0, 1] as const) {
      this.#listen(position, inputs[position], step);
    }
    if (this.#endsAt < Infinity) return undefined;
    // Once somebody has struck, another signal would only be confusing.
    if (this.#strikes.every((strike) => strike === undefined)) {
      this.#soundSignals(step);
    }
    const result = this.#judge();
    if (result) this.#closeRound(result, step);
    return result;
  }

  #listen(position: 0 | 1, input: Input | undefined, step: number): void {
    const isDown = input !== undefined && isStriking(input);
    // Bots see the present, and nobody has to wait for whoever is gone.
    const seen = input?.seenStep ?? step;
    const isNew = isDown && !this.#wasStriking[position];
    this.#wasStriking[position] = isDown;
    this.#seen[position] = Math.max(this.#seen[position], seen);
    if (isNew && seen >= this.#opensAt) this.#strikes[position] ??= seen;
  }

  #soundSignals(step: number): void {
    const [next] = this.#plan;
    if (!next || next.step > step) return;
    this.#plan = this.#plan.slice(1);
    if (next.signal === "BELL") this.#bell = step;
    this.log = [...this.log, { step, signal: next.signal }];
  }

  /** Nothing as long as somebody might still have been faster. */
  #judge(): RoundResult | undefined {
    const [first = Infinity, second = Infinity] = this.#strikes;
    const [one, other] = this.#seen;
    if (first === second) {
      if (first !== Infinity) {
        return { reason: this.#isFooled(first) ? "BOTH_FOOLED" : "TIE" };
      }
      const asleepAt = (this.#bell ?? Infinity) + marketBell.longestReaction;
      return Math.min(one, other) >= asleepAt
        ? { reason: "ASLEEP" }
        : undefined;
    }
    const faster = first < second ? 0 : 1;
    const [strike, answer, seen] =
      faster === 0 ? [first, second, other] : [second, first, one];
    const isFooled = this.#isFooled(strike);
    const latest = strike + (isFooled ? marketBell.sharedMistake : 0);
    if (answer === Infinity && seen < latest) return undefined;
    if (!isFooled) {
      const reaction = strike - (this.#bell ?? strike);
      const milliseconds = Math.round((reaction * 1000) / stepsPerSecond);
      return { reason: "FASTER", winner: faster, milliseconds };
    }
    const isShared = answer <= latest && this.#isFooled(answer);
    return isShared
      ? { reason: "BOTH_FOOLED" }
      : { reason: "FOOLED", winner: 1 - faster };
  }

  /** Whether somebody struck without having heard the bell. */
  #isFooled(strike: number): boolean {
    return strike < (this.#bell ?? Infinity) + marketBell.fastestReaction;
  }

  #closeRound(result: RoundResult, step: number): void {
    this.log = [...this.log, { step, ...result }];
    if (result.reason === "ASLEEP") this.#napCount++;
    const isHopeless =
      this.#roundCount >= marketBell.mostRounds ||
      this.#napCount >= marketBell.mostNaps;
    if (isHopeless && findLeader(countPoints(this.log)) === undefined) {
      const winner = drawInteger(this.#random, 0, 1);
      this.log = [...this.log, { step, reason: "LOT", winner }];
    }
    const isWon = Math.max(...countPoints(this.log)) >= marketBell.pointsToWin;
    if (isHopeless || isWon) this.#endsAt = step + marketBell.finaleLength;
    this.#roundCount++;
    this.#opensAt = step + marketBell.breakLength;
    this.#plan = this.#planRound(this.#opensAt);
    this.#bell = undefined;
    this.#strikes = [undefined, undefined];
  }

  #findFakeCounts(): readonly number[] {
    const { fakeCounts, pointsToWin } = marketBell;
    if (this.#roundCount === 1) return fakeCounts.first;
    return isDecisive(countPoints(this.log), pointsToWin)
      ? fakeCounts.decisive
      : fakeCounts.usual;
  }

  #planRound(opensAt: number): PlannedSignal[] {
    const drawTime = ({ least, most }: { least: number; most: number }) =>
      Math.round(least + this.#random() * (most - least));
    let step = Math.ceil(opensAt) + drawTime(marketBell.silence);
    const plan: PlannedSignal[] = [];
    const fakeCount = drawFrom(this.#random, this.#findFakeCounts());
    for (let fake = 0; fake < fakeCount; fake++) {
      plan.push({ signal: drawFrom(this.#random, fakes), step });
      step += drawTime(marketBell.gap);
    }
    return [...plan, { signal: "BELL", step }];
  }
}

/** Whoever has won the round hits the other one, who flies off for a moment. */
function strike(pawns: readonly Pawn[], result: RoundResult): Pawn[] {
  if (result.reason === "ASLEEP") return [...pawns];
  return pawns.map((pawn, position) => {
    const isHit = !("winner" in result) || result.winner !== position;
    // Who was just in the middle of a blow does not begin another one.
    const isSwinging = pawn.shoveCoolDownSteps > shoveCoolDown / 2;
    const outwards = Math.sign(findHomeX(position));
    if (!isHit) {
      return {
        ...pawn,
        velocityX: -outwards * marketBell.lungeSpeed,
        shoveCoolDownSteps: isSwinging
          ? pawn.shoveCoolDownSteps
          : shoveCoolDown,
      };
    }
    return {
      ...pawn,
      velocityX: outwards * marketBell.blowSpeed,
      staggerSteps: marketBell.staggerSteps,
    };
  });
}

function clamp(value: number, least: number, most: number): number {
  return Math.min(most, Math.max(least, value));
}
