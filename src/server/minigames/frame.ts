import type { ContestPhase, ContestView } from "../../shared/contest.ts";
import {
  countGameSteps,
  countdownSteps,
  waitForStart,
} from "../../shared/minigames/countdown.ts";
import {
  idle,
  stepMs,
  stepsPerSecond,
  type MovePawns,
} from "../../shared/movement.ts";
import { createRandom, drawInteger, type Random } from "../../shared/random.ts";
import type { Ranking } from "../board.ts";
import type { Contest, Contestant } from "../contest.ts";
import { Room, type Autopilot } from "../room.ts";
import type { BotStrength, Minigame, MinigameRound } from "./minigame.ts";

/** Time to read the explanation. Later, it ends as soon as everybody is ready. */
export const explanationMs = 12_000;
/** Every game has to end by itself before that. This is only a safety net. */
export const longestGameSteps = 60 * stepsPerSecond;
export const rankingSteps = 5 * stepsPerSecond;

/**
 * Leads through any minigame, from the explanation to the ranking. Once there is
 * a room, its steps are the only clock. So if the process was stopped for a
 * moment, nobody misses the countdown.
 */
export class MinigameContest implements Contest {
  readonly #game: Minigame;
  readonly #round: MinigameRound;
  readonly #random: Random;
  readonly #strengthOf: (figure: number) => BotStrength;
  readonly #figures: readonly number[];
  /**
   * From the start, because players may be away when the room opens and come back
   * later. Bots have made-up ones, so that their pawns have a place, too.
   */
  readonly #playerIds: readonly string[];
  /** By the position of the pawns. */
  readonly #isBot: boolean[];
  readonly #explainedAt: number;
  readonly #moveAfterStart: MovePawns;
  #now: number;
  #room: Room | undefined;
  /** Counted in the steps of the room. */
  #end: { step: number; ranking: Ranking } | undefined;

  constructor(options: {
    game: Minigame;
    contestants: readonly Contestant[];
    strengthOf: (figure: number) => BotStrength;
    random: Random;
    now: number;
  }) {
    const { game, contestants } = options;
    this.#game = game;
    this.#figures = contestants.map(({ figure }) => figure);
    this.#playerIds = contestants.map(
      ({ figure, playerId }) => playerId ?? `bot-${figure}`,
    );
    this.#isBot = contestants.map(({ playerId }) => playerId === undefined);
    this.#strengthOf = options.strengthOf;
    // How long a game takes must not change the dice that follow.
    this.#random = fork(options.random);
    this.#round = game.create({
      figureCount: contestants.length,
      random: this.#random,
    });
    this.#moveAfterStart = waitForStart(this.#round.rules.step);
    this.#now = options.now;
    this.#explainedAt = options.now + explanationMs;
  }

  get room(): Room | undefined {
    return this.#room;
  }

  get view(): ContestView {
    return {
      game: this.#game.id,
      ...this.#findPhase(),
      figures: this.#figures,
      details: this.#round.rules.details,
      ...(this.#end && { ranking: this.#end.ranking }),
    };
  }

  get ranking(): Ranking | undefined {
    if (!this.#end || this.#findPhase().remainingMs > 0) return undefined;
    return this.#end.ranking;
  }

  advance(now: number): void {
    // The clock of a computer may be set back, a game never runs backwards.
    this.#now = Math.max(this.#now, now);
    if (this.#now < this.#explainedAt) return;
    this.#room ??= this.#openRoom();
    this.#room.advance(this.#now);
  }

  assign({ figure, playerId }: Contestant): void {
    const position = this.#figures.indexOf(figure);
    const isBot = playerId === undefined;
    // Whoever leaves while two others are in a duel changes nothing here.
    if (position < 0 || this.#isBot[position] === isBot) return;
    this.#isBot[position] = isBot;
    this.#room?.setAutopilot(position, this.#createAutopilot(position));
  }

  #openRoom(): Room {
    const room = new Room({
      playerIds: this.#playerIds,
      pawns: this.#round.rules.pawns,
      move: this.#move,
      now: this.#explainedAt,
    });
    for (const position of this.#figures.keys()) {
      room.setAutopilot(position, this.#createAutopilot(position));
    }
    return room;
  }

  /** Also notices in which step exactly the game ends. */
  readonly #move: MovePawns = (pawns, inputs, step) => {
    const moved = this.#moveAfterStart(pawns, inputs, step);
    const { rules } = this.#round;
    const isOver = rules.isOver || countGameSteps(step) >= longestGameSteps;
    if (isOver && !this.#end) {
      const ranking = rules
        .rank()
        .map((group) => group.map((position) => this.#findFigure(position)));
      this.#end = { step, ranking };
    }
    return moved;
  };

  /** Nothing for the pawns of players. */
  #createAutopilot(position: number): Autopilot | undefined {
    if (!this.#isBot[position]) return undefined;
    const steer = this.#round.createBot({
      position,
      strength: this.#strengthOf(this.#findFigure(position)),
      random: fork(this.#random),
    });
    return (pawns, step) => {
      // Pages stop their players as well, so that the winner can celebrate.
      const isRunning = step > countdownSteps && !this.#end;
      return isRunning ? steer(pawns, countGameSteps(step)) : idle;
    };
  }

  #findFigure(position: number): number {
    const figure = this.#figures[position];
    if (figure === undefined) throw new Error(`Nobody has pawn ${position}`);
    return figure;
  }

  #findPhase(): { phase: ContestPhase; remainingMs: number } {
    if (!this.#room) {
      return {
        phase: "EXPLAINING",
        remainingMs: Math.max(0, this.#explainedAt - this.#now),
      };
    }
    const { step } = this.#room;
    const until = (phase: ContestPhase, lastStep: number) => ({
      phase,
      remainingMs: Math.max(0, (lastStep - step) * stepMs),
    });
    if (this.#end) return until("RANKING", this.#end.step + rankingSteps);
    if (step < countdownSteps) return until("COUNTDOWN", countdownSteps);
    return until("PLAYING", countdownSteps + longestGameSteps);
  }
}

/** A generator of its own that still follows from the first one. */
function fork(random: Random): Random {
  return createRandom(drawInteger(random, 0, 2 ** 32 - 1));
}
