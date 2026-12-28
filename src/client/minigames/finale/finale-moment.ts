import type { CoinFlight } from "./coins.ts";
import type { FinalePlan } from "./plan.ts";

/** How the end of a game goes on, for the scene. */
export interface FinaleMoment {
  /** Since the game was decided. */
  readonly seconds: number;
  readonly plan: FinalePlan;
  /** Positions of the pawns from best to worst, equal ones share a group. */
  readonly groups: readonly (readonly number[])[];
  /** What it was worth, coin by coin. */
  readonly coins: readonly CoinFlight[];
}
