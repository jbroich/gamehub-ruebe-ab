// Finte: two figures decide at the same time and in secret whether they strike,
// block or feint. Each of the three beats one of the others, and whatever
// somebody has not done for a while hits harder. Both see how hard, so everybody
// knows what the other one would like to do, and what that one expects.

import { createPawn, idle, stepsPerSecond, type Input } from "../movement.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Times are in steps. */
export const feint = {
  /** Whoever has none left loses. */
  teeth: 4,
  leastStrength: 1,
  mostStrength: 3,
  /** Whoever has not decided by then just stands there. */
  choosingSteps: 2.4 * stepsPerSecond,
  /** Whoever is so much too early only knew it sooner. */
  headStartSteps: 0.5 * stepsPerSecond,
  /** Once both have decided, there is one breath before it happens. */
  hushSteps: 0.3 * stepsPerSecond,
  /** To see what happened, before the next choice counts. */
  showSteps: 1.4 * stepsPerSecond,
  /** After that, whoever has more teeth wins. */
  mostExchanges: 5,
  /** The last blow has to land before the ranking covers it. */
  finaleSteps: 1.2 * stepsPerSecond,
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

export type Pair<Item> = readonly [first: Item, second: Item];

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

export function createFeintRules({ figureCount }: MinigameStart): FeintRules {
  if (figureCount !== 2) throw new RangeError("Two figures fight");
  const pawns = createFeintPawns();
  const choices: [FeintMove | undefined, FeintMove | undefined] = [
    undefined,
    undefined,
  ];
  let log: readonly FeintExchange[] = [];
  let opensAt = 1;
  let closesAt = opensAt + feint.choosingSteps;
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
    const losses: Pair<number> = [
      Math.min(first.teeth, strike(second, moves[1], moves[0])),
      Math.min(second.teeth, strike(first, moves[0], moves[1])),
    ];
    log = [...log, { step, moves, losses }];
    choices[0] = choices[1] = undefined;
    opensAt = step + feint.showSteps;
    closesAt = opensAt + feint.choosingSteps;
    const isDecided =
      readStandings(log).some(({ teeth }) => teeth === 0) ||
      log.length >= feint.mostExchanges;
    if (isDecided) endsAt = step + feint.finaleSteps;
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
      const [first, second] = readStandings(log);
      if (first.teeth === second.teeth) return [[0, 1]];
      return first.teeth > second.teeth ? [[0], [1]] : [[1], [0]];
    },
  };
}
