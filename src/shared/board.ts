import { district, startPad, type Pad } from "./map.ts";

/** Every number of the rules. Starting values, see PLAN.md 3.1. */
export const rules = {
  fewestFigures: 2,
  mostFigures: 6,
  roundChoices: [5, 8, 12],
  dieFaces: 6,
  startCash: 10,
  cashPadGain: 3,
  turfPrice: 8,
  /** What a takeover costs on top of what the owner paid. */
  takeoverSurcharge: 4,
  toll: 2,
  duelStake: 3,
  /**
   * For the first to the last place of a minigame, from two figures to six. The
   * winner always gets the same, as turfs do not cost more with more figures.
   */
  payouts: [
    [10, 6],
    [10, 6, 3],
    [10, 6, 3, 1],
    [10, 7, 4, 2, 1],
    [10, 7, 5, 3, 2, 1],
  ],
  /**
   * For everybody of the winning and of the losing team, however large they are.
   * Both sides win about equally often, so nobody earns more on average because
   * of the side they were put on. All together get as much as without teams.
   */
  teamPayouts: { winner: 8, loser: 2 },
  /** Short, because everybody else has to wait for it. */
  decisionLimitMs: 10_000,
  /** Leaves a moment to see where a walk has ended. */
  arrivalMs: 300,
} as const;

/** The board only knows maps as data, so that more of them can follow. */
export interface BoardMap {
  pads: readonly Pad[];
  startPad: number;
  /** Where a trap may carry someone, always into another area. */
  trapTargets: readonly number[];
}

/** Two targets per area, none of them a fork or a turf. */
export const districtMap: BoardMap = {
  pads: district,
  startPad,
  trapTargets: [3, 34, 15, 41, 46, 51, 58, 61, 68, 75, 87, 94],
};

/** The first three belong to every turn, the minigame to the whole round. */
export type BoardPhase = "ROLL" | "WALK" | "PAD" | "MINIGAME" | "FINISHED";

export const decisionKinds = ["DIE", "WAY", "TURF", "SWAP", "DUEL"] as const;

export type DecisionKind = (typeof decisionKinds)[number];

/**
 * One of the options of a decision. The number is the value of a die (`DIE`),
 * a pad (`WAY`, `TURF`) or a figure (`SWAP`, `DUEL`).
 */
export type Choice = number | "PASS";

export interface Decision<Option extends Choice = Choice> {
  kind: DecisionKind;
  /** Everything that is allowed. `PASS` is only in here if passing is allowed. */
  options: readonly Option[];
  /** What is chosen when the time is up. */
  fallback: Option;
  /** What the turf costs. Only for `TURF`. */
  price?: number;
}

/** A game that is played outside of the board, which only needs its ranking. */
export interface GameRequest {
  kind: "MINIGAME" | "DUEL";
  /** Who takes part. In a duel, the challenger comes first. */
  figures: readonly number[];
}

export type Dice = readonly [number, number];

/** The number of a figure is its position in the list. */
export interface FigureView {
  pad: number;
  cash: number;
  /** Only after the last round. Equal figures share the better placement. */
  placement?: number;
}

/** What the only figure is doing that may do something right now. */
export interface TurnView {
  figure: number;
  /** Missing until they are rolled. */
  dice?: Dice;
  /** The value of the chosen die. */
  picked?: number;
  /** How much of the chosen die is left to walk. */
  stepsLeft: number;
  /** What everybody is waiting for. Missing while there is nothing to decide. */
  deciding?: DecisionKind;
}

export interface TurfView {
  pad: number;
  owner: number;
  takeoverPrice: number;
}

/** The board as one player sees it. Nothing on it is a secret. */
export interface BoardView {
  /** The figure of the player this view is for. */
  you: number;
  round: number;
  rounds: number;
  phase: BoardPhase;
  /** All figures, in the order of their turns in this round. */
  order: readonly number[];
  /** Missing during the minigame and after the end. */
  turn?: TurnView;
  figures: FigureView[];
  /** Only turfs that belong to someone. */
  turfs: TurfView[];
  /** What this player has to decide right now. */
  decision?: Decision & { remainingMs: number };
  /** The game the board is waiting for. */
  game?: GameRequest;
}

/**
 * What happened, in this order. Everyone may see every event. Together they
 * explain every change of position, cash and turf, so that the browser can
 * animate from them. Amounts are never negative.
 */
export type BoardEvent =
  | { type: "ROUND_STARTED"; round: number }
  | { type: "TURN_STARTED"; figure: number }
  | { type: "ROLLED"; figure: number; dice: Dice }
  | { type: "PICKED"; figure: number; die: number }
  | { type: "STEPPED"; figure: number; from: number; to: number }
  /** The amount goes to the owner. It is 0 if the figure is broke. */
  | {
      type: "TOLL_PAID";
      figure: number;
      owner: number;
      pad: number;
      amount: number;
    }
  | { type: "CASH_FOUND"; figure: number; pad: number; amount: number }
  | { type: "TURF_CLAIMED"; figure: number; pad: number; price: number }
  | {
      type: "TURF_TAKEN_OVER";
      figure: number;
      previousOwner: number;
      pad: number;
      price: number;
    }
  /** Whoever stops on a turf without a choice still gets to hear why. */
  | { type: "OWN_TURF_VISITED"; figure: number; pad: number }
  | { type: "TURF_TOO_EXPENSIVE"; figure: number; pad: number; price: number }
  /** The other figure goes the opposite way. */
  | {
      type: "SWAPPED";
      figure: number;
      other: number;
      from: number;
      to: number;
    }
  | { type: "TRAPPED"; figure: number; from: number; to: number }
  /** The figure could have done something on its pad, but did not. */
  | { type: "PASSED"; figure: number; kind: "TURF" | "SWAP" | "DUEL" }
  | { type: "DUEL_STARTED"; challenger: number; opponent: number }
  /** The amount goes from the loser to the winner. */
  | { type: "DUEL_WON"; winner: number; loser: number; amount: number }
  | { type: "DUEL_DRAWN"; challenger: number; opponent: number }
  | { type: "MINIGAME_STARTED" }
  | { type: "PAID_OUT"; figure: number; placement: number; amount: number }
  /** The placement of every figure. */
  | { type: "FINISHED"; placements: readonly number[] };

/**
 * How long everybody watches an event before the next one happens. The server
 * waits exactly as long as the scene needs, so that the show neither falls
 * behind nor makes anybody wait for nothing.
 */
export const watchMs: Readonly<Record<BoardEvent["type"], number>> = {
  ROUND_STARTED: 0,
  TURN_STARTED: 700,
  // Everybody has a throw of their own, see `throws.ts`.
  ROLLED: 1350,
  PICKED: 400,
  STEPPED: 380,
  // Whoever walks on pays on the way.
  TOLL_PAID: 0,
  CASH_FOUND: 900,
  TURF_CLAIMED: 1000,
  TURF_TAKEN_OVER: 1300,
  // Long enough to notice that this was all.
  OWN_TURF_VISITED: 400,
  TURF_TOO_EXPENSIVE: 400,
  SWAPPED: 1200,
  TRAPPED: 2300,
  PASSED: 400,
  // The server starts both games at once, because they begin with a long
  // explanation. Pages show them as soon as this is over.
  DUEL_STARTED: 1800,
  MINIGAME_STARTED: 900,
  DUEL_WON: 1500,
  DUEL_DRAWN: 1300,
  PAID_OUT: 1800,
  FINISHED: 0,
};
