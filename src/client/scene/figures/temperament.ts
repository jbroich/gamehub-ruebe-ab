import type { Brawl } from "./brawls/brawl.ts";
import type { ClipPlan } from "./clip.ts";
import type { Finale } from "./finales/finale.ts";
import type { GaitPlan } from "./gait.ts";
import type { Riding } from "./rides/riding.ts";
import type { Handling } from "./handling/handling.ts";
import type { Tugging } from "./tugging/tugging.ts";

/** How a figure moves. Its design says how it looks. */
export interface Temperament {
  readonly walk: GaitPlan;
  readonly run: GaitPlan;
  readonly brawl: Brawl;
  readonly riding: Riding;
  /** Without a sound. Whoever stops freezes in the middle of a step. */
  readonly sneak: GaitPlan;
  readonly tugging: Tugging;
  readonly breath: { readonly depth: number; readonly seconds: number };
  /** Some cannot even stand still. */
  readonly bounce?: {
    readonly height: number;
    readonly perSecond: number;
    readonly sway: number;
  };
  readonly landing: {
    readonly depth: number;
    /** Until the lowest point. Getting up again takes several times as long. */
    readonly seconds: number;
    readonly squash: number;
  };
  /** Small habits while standing. Starts and ends in the stance. */
  readonly habits: ClipPlan;
  /**
   * At 0 the feet leave the ground, before that the figure ducks. The last key
   * is the moment before the feet touch the ground again.
   */
  readonly jump: ClipPlan;
  /** Whoever is shoved leans to where the push leads, that comes on top. */
  readonly stagger: ClipPlan;
  /** Hits at once, because the shoved one flies off at the same moment. */
  readonly shove: ClipPlan;
  readonly fall: ClipPlan;
  readonly cheer: ClipPlan;
  readonly sulk: ClipPlan;
  /** On something that slides. The feet stay where they are. */
  readonly surf: ClipPlan;
  /** Below something. Gets down at once, and stays there as long as it takes. */
  readonly duck: ClipPlan;
  readonly handling: Handling;
  /**
   * On a rope that comes from above. Pulls it down at 0, and holds on to it with
   * raised arms in the end.
   */
  readonly haul: ClipPlan;
  /** With one hand in something that it had better not be in. */
  readonly reach: ClipPlan;
  /**
   * On a handle that moves back and forth, see `sawReach`. Not a matter of time:
   * the handle is close at 0 and as far away as it gets at 1.
   */
  readonly saw: ClipPlan;
  readonly finale: Finale;
  /**
   * Throws the dice of the board. Is played once. When the dice leave and where
   * they come from follows `scene/board/throws.ts`.
   */
  readonly roll: ClipPlan;
}
