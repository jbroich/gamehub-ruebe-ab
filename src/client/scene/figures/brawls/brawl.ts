import type { ClipPlan } from "../clip.ts";

/** What somebody does in a fight that is about more than shoving. */
export interface Brawl {
  /** Waits for the right moment, ready for anything. */
  readonly guard: ClipPlan;
  /** Covers up at once and stays like that. */
  readonly block: ClipPlan;
  /**
   * Points at something behind the other one that is not there, while the other
   * fist waits behind the back.
   */
  readonly feint: ClipPlan;
}
