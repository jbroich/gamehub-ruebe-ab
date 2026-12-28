import type { Random } from "../../shared/random.ts";
import type {
  MinigameRules,
  MinigameStart,
} from "../../shared/minigames/rules.ts";
import type { Autopilot } from "../room.ts";

export type MinigameKind = "EVERYONE" | "EVEN_TEAMS" | "UNEVEN_TEAMS" | "DUEL";

export type BotStrength = "WEAK" | "AVERAGE" | "STRONG";

export interface BotOptions {
  /** Which of the pawns it steers. */
  position: number;
  strength: BotStrength;
  random: Random;
}

/** One round of a minigame. */
export interface MinigameRound {
  rules: MinigameRules;
  /**
   * Bots count the steps like the rules do. They may join at any time, because
   * they take over from players who leave.
   */
  createBot: (options: BotOptions) => Autopilot;
}

/** Everything the server has to know about a minigame. */
export interface Minigame {
  /** Pages find the scene and the explanation by it. */
  readonly id: string;
  readonly kind: MinigameKind;
  /**
   * The game draws the teams itself and tells nobody who is on which side. The
   * order of the pawns is known to everybody, so then it is just the one in which
   * they sit at the board.
   */
  readonly hasSecretTeams?: boolean;
  /** With how many figures it works. */
  readonly figureCounts: readonly number[];
  create(start: MinigameStart): MinigameRound;
}
