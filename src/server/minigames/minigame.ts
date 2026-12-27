import type { Random } from "../../shared/random.ts";
import type {
  MinigameRules,
  MinigameStart,
} from "../../shared/minigames/rules.ts";
import type { Autopilot } from "../room.ts";

export type MinigameKind =
  "EVERYONE" | "TWO_AGAINST_TWO" | "ONE_AGAINST_THREE" | "DUEL";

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
  /** With how many figures it works. */
  readonly figureCounts: readonly number[];
  create(start: MinigameStart): MinigameRound;
}
