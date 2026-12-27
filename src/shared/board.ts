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
  pickLimitMs: 20_000,
  decisionLimitMs: 10_000,
  stepMs: 400,
  /** Leaves time to see what happened before the next thing does. */
  pauseMs: 800,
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

export type BoardPhase = "ROLL" | "WALK" | "PADS" | "MINIGAME" | "FINISHED";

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

/** The number of a figure is its position in the list. */
export interface FigureView {
  pad: number;
  cash: number;
  /** The chosen die. Before everyone has chosen, a player only sees their own. */
  picked?: number;
  stepsLeft: number;
  /** What the others are waiting for. Missing once the figure has decided. */
  deciding?: DecisionKind;
  /** Only after the last round. Equal figures share the better placement. */
  placement?: number;
}

export interface TurfView {
  pad: number;
  owner: number;
  takeoverPrice: number;
}

/** What one player may know about the board. */
export interface BoardView {
  /** The figure of the player this view is for. */
  you: number;
  round: number;
  rounds: number;
  phase: BoardPhase;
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
  /** Comes for all figures at once, after everyone has picked. */
  | {
      type: "ROLLED";
      figure: number;
      dice: readonly [number, number];
      picked: number;
    }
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
  /** The other figure goes the opposite way. */
  | {
      type: "SWAPPED";
      figure: number;
      other: number;
      from: number;
      to: number;
    }
  | { type: "TRAPPED"; figure: number; from: number; to: number }
  | { type: "DUEL_STARTED"; challenger: number; opponent: number }
  /** The amount goes from the loser to the winner. */
  | { type: "DUEL_WON"; winner: number; loser: number; amount: number }
  | { type: "DUEL_DRAWN"; challenger: number; opponent: number }
  | { type: "MINIGAME_STARTED" }
  | { type: "PAID_OUT"; figure: number; placement: number; amount: number }
  /** The placement of every figure. */
  | { type: "FINISHED"; placements: readonly number[] };
