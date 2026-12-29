import type { Ranking } from "./prizes.ts";

/** A minigame or duel goes through these phases, always in this order. */
export type ContestPhase = "EXPLAINING" | "COUNTDOWN" | "PLAYING" | "RANKING";

/** What every page sees of a running minigame or duel. */
export interface ContestView {
  /** Which scene and which explanation the browser shows, such as `shredder`. */
  game: string;
  phase: ContestPhase;
  /** Until the next phase begins, at the latest. */
  remainingMs: number;
  /**
   * During the explanation and in the last phase, the figures of players who have
   * not said yet that they are ready to go on. Nobody waits for bots.
   */
  unready?: readonly number[];
  /**
   * During the explanation, the figures of players who try the game out on their
   * own page right now, no matter if they are ready. Missing if nobody does.
   */
  practicing?: readonly number[];
  /** For so many steps of the room, everybody waits for the start signal. */
  countdownSteps: number;
  /** The figures that take part, in the order of the pawns of the room. */
  figures: readonly number[];
  /**
   * What the scene has to know besides the pawns, only what may be public.
   * Everything that follows from the number of the step does not belong here.
   */
  details?: unknown;
  /**
   * What only the player of this page may know, no matter who else takes part.
   * Missing for whoever watches, and in games without secrets.
   */
  privateDetails?: unknown;
  /** Groups from best to worst, only in the last phase. A tie is one group. */
  ranking?: Ranking;
  /**
   * What the game was worth, in the order of `figures`. Only in the last phase.
   * Less than nothing for whoever has to pay.
   */
  prizes?: readonly number[];
  /**
   * How long the last phase takes if nobody shortens it, in steps of the room.
   * Together with `remainingMs`, it tells a page that comes late where it is.
   */
  finaleSteps?: number;
}
