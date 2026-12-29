import type { GameRequest, Teams } from "../shared/board.ts";
import type { ContestView } from "../shared/contest.ts";
import type { Random } from "../shared/random.ts";
import type { Ranking } from "../shared/prizes.ts";
import type { Room } from "./room.ts";

/** Who controls a figure during a contest. */
export interface Contestant {
  figure: number;
  /** Missing if a bot plays. Changes when players leave or come back. */
  playerId: string | undefined;
}

/**
 * A minigame or duel from the explanation to the ranking. This is all the
 * session knows about it, no matter which game it is.
 */
export interface Contest {
  /** Where the pawns are, for the pages of the players. */
  readonly room: Room | undefined;
  /** The same for everybody, so without anything that only one may know. */
  readonly view: ContestView;
  /** Missing until the contest is completely over. */
  readonly ranking: Ranking | undefined;
  /** Whether the groups of the ranking are teams that played each other. */
  readonly hasTeams?: boolean;
  /** Who is with whom, from the start. Missing if nobody may know it. */
  readonly teams?: Teams | undefined;
  /** What only this figure may know. Nothing for whoever does not take part. */
  privateDetailsFor?(figure: number): unknown;
  /** Has to be called more often than pawns take steps. */
  advance(now: number): void;
  /**
   * The player of this figure does not need to read any longer, neither the
   * explanation nor how it ended.
   */
  setReady?(figure: number): void;
  /**
   * The player of this figure tries the game out on their own page, or comes back
   * from there. During the explanation, they get more time for it.
   */
  setPracticing?(figure: number, isPracticing: boolean): void;
  /** Lets a bot take over from a player, or the other way around. */
  assign(contestant: Contestant): void;
}

export type StartContest = (options: {
  request: GameRequest;
  /** In the order of `request.figures`. */
  contestants: readonly Contestant[];
  random: Random;
  now: number;
}) => Contest;
