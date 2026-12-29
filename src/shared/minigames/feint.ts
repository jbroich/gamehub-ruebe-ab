// Finte: two figures decide at the same time and in secret whether they strike,
// block or feint. Each of the three beats one of the others, and whatever
// somebody has not done for a while hits harder. Both see how hard, so everybody
// knows what the other one would like to do, and what that one expects.

import { createPawn, idle, stepsPerSecond, type Input } from "../movement.ts";
import { drawInteger } from "../random.ts";
import { findLeader, type Pair, rankPair } from "./duel.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Times are in steps. */
export const feint = {
  /** Whoever has none left loses. */
  teeth: 6,
  leastStrength: 1,
  mostStrength: 3,
  /**
   * Whoever has not decided by then just stands there. By the number of the
   * exchange, and the last one is for all others: at first, everybody still has
   * to find the keys.
   */
  choosingSteps: [5, 4.5, 4, 3.5, 3].map((seconds) => seconds * stepsPerSecond),
  /** Whoever is so much too early only knew it sooner. */
  headStartSteps: 0.5 * stepsPerSecond,
  /** Once both have decided, there is one breath before it happens. */
  hushSteps: 0.5 * stepsPerSecond,
  /** To see what happened, before the next choice counts. */
  showSteps: 2.7 * stepsPerSecond,
  /**
   * After that, whoever has more teeth wins. If nobody has, the next one who
   * loses a tooth has lost.
   */
  mostExchanges: 8,
  /** Whoever only ever agrees with the other one has to leave it to chance. */
  lastExchange: 10,
  /** The same goes for two who only stand around. */
  mostNaps: 3,
  /** The last blow has to land before the ranking covers it. */
  finaleSteps: 2.4 * stepsPerSecond,
  /** So far from the middle, both stand. */
  homeX: 1.12,
} as const;

export const feintMoves = ["STRIKE", "BLOCK", "FEINT"] as const;
export type FeintMove = (typeof feintMoves)[number];

/** Which move is beaten by which one. */
const victims: Readonly<Record<FeintMove, FeintMove>> = {
  STRIKE: "FEINT",
  BLOCK: "STRIKE",
  FEINT: "BLOCK",
};

/** What both did in the same step. Whoever did not decide did nothing. */
export interface FeintExchange {
  readonly step: number;
  readonly moves: Pair<FeintMove | "NOTHING">;
  /** How many teeth it cost each of them. */
  readonly losses: Pair<number>;
}

export interface FeintDetails {
  /** From this step on, both have to choose, */
  readonly opensAt: number;
  /** and in this one, it happens. Earlier if both have decided. */
  readonly closesAt: number;
  /** Everybody may know that somebody has decided, but not what. */
  readonly hasChosen: Pair<boolean>;
  /** Everything that is over. Never anything that is still to come. */
  readonly log: readonly FeintExchange[];
  /** Once it is decided. */
  readonly winner?: 0 | 1;
}

export interface FeintPrivateDetails {
  /** What this player is about to do. */
  readonly choice?: FeintMove;
}

export type Strengths = Readonly<Record<FeintMove, number>>;

/** How a fighter is doing. Both see that of both. */
export interface FeintStanding {
  readonly teeth: number;
  readonly strengths: Strengths;
}

export interface FeintRules extends MinigameRules {
  readonly details: FeintDetails;
  privateDetailsFor(position: number): FeintPrivateDetails;
}

const fresh: FeintStanding = {
  teeth: feint.teeth,
  strengths: {
    STRIKE: feint.leastStrength,
    BLOCK: feint.leastStrength,
    FEINT: feint.leastStrength,
  },
};

/** The first one stands on the left, like its card on the page. */
export function createFeintPawns() {
  return [-1, 1].map((side) => ({
    ...createPawn(side * feint.homeX, 0),
    facingX: -side,
    facingZ: 0,
  }));
}

/** Where the other one stands: 1 for the right, -1 for the left. */
function sideOfRival(position: number): number {
  return position === 0 ? 1 : -1;
}

/**
 * The key that points at the other one strikes, the one that points away blocks,
 * whichever side somebody stands on.
 */
export function readMove(
  { x, z }: Input,
  position: number,
): FeintMove | undefined {
  if (z > 0) return "FEINT";
  if (x === 0) return undefined;
  return Math.sign(x) === sideOfRival(position) ? "STRIKE" : "BLOCK";
}

/** What somebody presses for a move, for bots and for examples. */
export function pressMove(move: FeintMove, position: number): Input {
  switch (move) {
    case "STRIKE":
      return { ...idle, x: sideOfRival(position) };
    case "BLOCK":
      return { ...idle, x: -sideOfRival(position) };
    default:
      return { ...idle, z: 1 };
  }
}

/** Whether the first move hits somebody who does the second one. */
export function beats(
  move: FeintMove | "NOTHING",
  other: FeintMove | "NOTHING",
): boolean {
  if (move === "NOTHING") return false;
  // Two fists meet two faces.
  if (move === "STRIKE" && other === "STRIKE") return true;
  // Whoever dozes off is hit by everything, but nobody can block a yawn.
  if (other === "NOTHING") return move !== "BLOCK";
  return victims[move] === other;
}

/** How both are doing after everything up to this step. */
export function readStandings(
  log: readonly FeintExchange[],
  seenStep = Infinity,
): Pair<FeintStanding> {
  let standings: Pair<FeintStanding> = [fresh, fresh];
  for (const { step, moves, losses } of log) {
    if (step > seenStep) break;
    const [first, second] = standings;
    standings = [
      settle(first, moves[0], losses[0]),
      settle(second, moves[1], losses[1]),
    ];
  }
  return standings;
}

function settle(
  { teeth, strengths }: FeintStanding,
  used: FeintMove | "NOTHING",
  loss: number,
): FeintStanding {
  // Dozing off is no rest.
  const grow = (move: FeintMove) => {
    if (used === "NOTHING") return strengths[move];
    if (used === move) return feint.leastStrength;
    return Math.min(feint.mostStrength, strengths[move] + 1);
  };
  return {
    teeth: Math.max(0, teeth - loss),
    strengths: {
      STRIKE: grow("STRIKE"),
      BLOCK: grow("BLOCK"),
      FEINT: grow("FEINT"),
    },
  };
}

/** How long both may think about an exchange. The first one has the index 0. */
export function findChoosingSteps(index: number): number {
  const { choosingSteps } = feint;
  return choosingSteps[index] ?? choosingSteps.at(-1) ?? 0;
}

/** Whether everything can be over with the next exchange. */
export function isLastBite(log: readonly FeintExchange[]): boolean {
  const teeth = readStandings(log).map((standing) => standing.teeth);
  return log.length >= feint.mostExchanges - 1 || Math.min(...teeth) <= 2;
}

export function createFeintRules({
  figureCount,
  random,
}: MinigameStart): FeintRules {
  if (figureCount !== 2) throw new RangeError("Two figures fight");
  const pawns = createFeintPawns();
  const choices: [FeintMove | undefined, FeintMove | undefined] = [
    undefined,
    undefined,
  ];
  let log: readonly FeintExchange[] = [];
  let opensAt = 1;
  let closesAt = opensAt + findChoosingSteps(0);
  let winner: 0 | 1 | undefined;
  /** When the ranking may come, once it is decided. */
  let endsAt = Infinity;
  let isOver = false;

  function listen(position: 0 | 1, input: Input | undefined, step: number) {
    if (step < opensAt - feint.headStartSteps) return;
    // Whoever has decided has decided.
    choices[position] ??= input && readMove(input, position);
    if (!choices[0] || !choices[1]) return;
    const hushedAt = Math.max(opensAt, step) + feint.hushSteps;
    closesAt = Math.min(closesAt, hushedAt);
  }

  function resolve(step: number): void {
    const moves = [
      choices[0] ?? "NOTHING",
      choices[1] ?? "NOTHING",
    ] as const satisfies FeintExchange["moves"];
    const [first, second] = readStandings(log);
    const strike = (
      { strengths }: FeintStanding,
      move: FeintMove | "NOTHING",
      other: FeintMove | "NOTHING",
    ) => (move !== "NOTHING" && beats(move, other) ? strengths[move] : 0);
    const rate = (kept: number): Pair<number> => [
      Math.min(first.teeth - kept, strike(second, moves[1], moves[0])),
      Math.min(second.teeth - kept, strike(first, moves[0], moves[1])),
    ];
    let losses = rate(0);
    // Two without teeth would be no winner, so everybody keeps their last one.
    if (losses[0] === first.teeth && losses[1] === second.teeth) {
      losses = rate(1);
    }
    log = [...log, { step, moves, losses }];
    choices[0] = choices[1] = undefined;
    opensAt = step + feint.showSteps;
    closesAt = opensAt + findChoosingSteps(log.length);
    winner = findWinner();
    if (winner !== undefined) endsAt = step + feint.finaleSteps;
  }

  function findWinner(): 0 | 1 | undefined {
    const [first, second] = readStandings(log);
    const isToothless = first.teeth === 0 || second.teeth === 0;
    const naps = log.filter(({ moves }) =>
      moves.every((move) => move === "NOTHING"),
    );
    const isAsleep = naps.length >= feint.mostNaps;
    const isLate = isAsleep || log.length >= feint.mostExchanges;
    if (!isToothless && !isLate) return undefined;
    const leader = findLeader([first.teeth, second.teeth]);
    const isEndless = isAsleep || log.length >= feint.lastExchange;
    if (leader !== undefined || !isEndless) return leader;
    return drawInteger(random, 0, 1) === 0 ? 0 : 1;
  }

  return {
    pawns,
    get details() {
      return {
        opensAt,
        closesAt,
        hasChosen: [
          choices[0] !== undefined,
          choices[1] !== undefined,
        ] as const,
        log,
        ...(winner !== undefined && { winner }),
      };
    },
    privateDetailsFor(position) {
      const choice = position === 0 ? choices[0] : choices[1];
      return choice ? { choice } : {};
    },
    // The pawns never move, or they would tell what somebody is up to.
    step(pawns, inputs, step) {
      if (step >= endsAt) isOver = true;
      if (endsAt < Infinity) return [...pawns];
      listen(0, inputs[0], step);
      listen(1, inputs[1], step);
      if (step >= closesAt) resolve(step);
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
