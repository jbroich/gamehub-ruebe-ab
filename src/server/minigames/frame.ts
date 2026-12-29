import type { Teams } from "../../shared/board.ts";
import type { ContestPhase, ContestView } from "../../shared/contest.ts";
import {
  countGameSteps,
  openingSteps,
  waitForStart,
} from "../../shared/minigames/countdown.ts";
import { countSmallerTeam } from "../../shared/minigames/teams.ts";
import {
  idle,
  stepMs,
  stepsPerSecond,
  type MovePawns,
} from "../../shared/movement.ts";
import { findPrizes, type Ranking } from "../../shared/prizes.ts";
import { createRandom, drawInteger, type Random } from "../../shared/random.ts";
import type { Contest, Contestant } from "../contest.ts";
import { Room, type Autopilot } from "../room.ts";
import type {
  BotStrength,
  Minigame,
  MinigameKind,
  MinigameRound,
} from "./minigame.ts";

/** How long everything around a minigame takes. */
export interface Durations {
  /** Time to read the explanation, if only bots take part and others watch. */
  readonly explanationMs: number;
  /**
   * Players say themselves when they are ready. Whoever does not is only waited
   * for so long.
   */
  readonly patienceMs: number;
  /** The same for whoever tries the game out on their own page meanwhile. */
  readonly practiceMs: number;
  /** With whatever has to happen before the first number, see `findCount`. */
  readonly countdownSteps: number;
  /** The end, the stage of the winner, the payout and the ranking. */
  readonly rankingSteps: number;
  /** The same if only bots took part. Whoever watches has seen enough soon. */
  readonly botRankingSteps: number;
}

/** Until then, everybody sees at least who won, however often they press. */
export const leastRankingSteps = Math.round(2.4 * stepsPerSecond);

const usualDurations: Durations = {
  explanationMs: 12_000,
  patienceMs: 45_000,
  practiceMs: 90_000,
  countdownSteps: 3 * stepsPerSecond,
  // The fanfare of the winner takes 5.5 seconds from the moment the stage opens.
  rankingSteps: Math.round(7.7 * stepsPerSecond),
  botRankingSteps: 3 * stepsPerSecond,
};
/**
 * Everybody else has to wait for a duel, and it interrupts a turn. The first two
 * seconds of its explanation still belong to the board, which shows who
 * challenges whom.
 */
const duelDurations: Durations = {
  // Whoever only watches two bots does not have to know the keys, but what the two
  // are up to. The example says so in three captions.
  explanationMs: 10_000,
  patienceMs: 30_000,
  // Long enough for a whole duel, and a bit of the next one.
  practiceMs: 60_000,
  // Long enough to read what it takes to win, and what is at stake.
  countdownSteps: 3 * stepsPerSecond,
  // Here, it is one bar shorter.
  rankingSteps: 6 * stepsPerSecond,
  botRankingSteps: 2.5 * stepsPerSecond,
};
/** Whoever comes back from practicing still has so much time to read. */
export const returnMs = 15_000;
/** Whoever has already seen it only has to see who fights, and remember how. */
const knownDuel = { explanationMs: 6000, patienceMs: 20_000 } as const;

/**
 * @param isKnown Whether it was already played in this session.
 * @param hasPlayers Whether anybody has to find their own figure. Bots do not.
 */
export function findDurations(
  kind: MinigameKind,
  { isKnown, hasPlayers }: { isKnown: boolean; hasPlayers: boolean },
): Durations {
  const durations = kind === "DUEL" ? duelDurations : usualDurations;
  return {
    ...durations,
    ...(kind === "DUEL" && isKnown && knownDuel),
    countdownSteps: durations.countdownSteps + (hasPlayers ? openingSteps : 0),
  };
}

/** Every game has to end by itself before that. This is only a safety net. */
export const longestGameSteps = 60 * stepsPerSecond;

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
  readonly #durations: Durations;
  /** The positions of players who want to begin, or to go on after the end. */
  readonly #ready = new Set<number>();
  /** The positions of players who try the game out on their own page. */
  readonly #practicing = new Set<number>();
  /** Whether everybody waits for one of them, and until when they did. */
  #isPracticeAwaited = false;
  #practicedUntil = -Infinity;
  readonly #openedAt: number;
  /** Until then it is explained. Changes as long as there is no room. */
  #explainedAt = 0;
  readonly #moveAfterStart: MovePawns;
  #now: number;
  #room: Room | undefined;
  /** Counted in the steps of the room. */
  #end:
    | {
        /** In which the game was decided. */
        readonly step: number;
        /** After which everything is over, unless nobody wants to wait. */
        readonly plannedStep: number;
        lastStep: number;
        readonly ranking: Ranking;
      }
    | undefined;

  constructor(options: {
    game: Minigame;
    contestants: readonly Contestant[];
    strengthOf: (figure: number) => BotStrength;
    /** Whether it was already played, see `findDurations`. */
    isKnown: boolean;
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
    this.#durations = findDurations(game.kind, {
      isKnown: options.isKnown,
      hasPlayers: this.#isBot.includes(false),
    });
    const { countdownSteps } = this.#durations;
    this.#moveAfterStart = waitForStart(this.#round.rules.step, countdownSteps);
    this.#now = this.#openedAt = options.now;
    this.#updateStart();
  }

  get room(): Room | undefined {
    return this.#room;
  }

  get view(): ContestView {
    return {
      game: this.#game.id,
      ...this.#findPhase(),
      countdownSteps: this.#durations.countdownSteps,
      ...((!this.#room || this.#end) && { unready: this.#findUnready() }),
      ...this.#describePractice(),
      figures: this.#figures,
      details: this.#round.rules.details,
      ...(this.#end && {
        ranking: this.#end.ranking,
        prizes: this.#listPrizes(this.#end.ranking),
        finaleSteps: this.#end.plannedStep - this.#end.step,
      }),
    };
  }

  get ranking(): Ranking | undefined {
    if (!this.#end || this.#findPhase().remainingMs > 0) return undefined;
    return this.#end.ranking;
  }

  get hasTeams(): boolean {
    const { kind } = this.#game;
    return kind === "EVEN_TEAMS" || kind === "UNEVEN_TEAMS";
  }

  get teams(): Teams | undefined {
    const { kind, hasSecretTeams } = this.#game;
    if (!this.hasTeams || hasSecretTeams) return undefined;
    const { length } = this.#figures;
    // The pawns of one team come first, see `TeamDraw`.
    const size = kind === "EVEN_TEAMS" ? length / 2 : countSmallerTeam(length);
    return [this.#figures.slice(0, size), this.#figures.slice(size)];
  }

  privateDetailsFor(figure: number): unknown {
    const position = this.#figures.indexOf(figure);
    if (position < 0) return undefined;
    return this.#round.rules.privateDetailsFor?.(position);
  }

  advance(now: number): void {
    // The clock of a computer may be set back, a game never runs backwards.
    this.#now = Math.max(this.#now, now);
    if (this.#now < this.#explainedAt) return;
    this.#room ??= this.#openRoom();
    this.#room.advance(this.#now);
  }

  setReady(figure: number): void {
    const position = this.#figures.indexOf(figure);
    if (position < 0) return;
    this.#ready.add(position);
    this.#updateStart();
    this.#updateEnd();
  }

  setPracticing(figure: number, isPracticing: boolean): void {
    const position = this.#figures.indexOf(figure);
    if (position < 0 || this.#room) return;
    if (isPracticing) this.#practicing.add(position);
    else this.#practicing.delete(position);
    this.#updateStart();
  }

  assign({ figure, playerId }: Contestant): void {
    const position = this.#figures.indexOf(figure);
    const isBot = playerId === undefined;
    // Whoever leaves while two others are in a duel changes nothing here.
    if (position < 0 || this.#isBot[position] === isBot) return;
    this.#isBot[position] = isBot;
    this.#updateStart();
    this.#updateEnd();
    this.#room?.setAutopilot(position, this.#createAutopilot(position));
  }

  #findUnready(): number[] {
    return this.#figures.filter(
      (_, position) => !this.#isBot[position] && !this.#ready.has(position),
    );
  }

  #describePractice(): Pick<ContestView, "practicing"> {
    if (this.#room) return {};
    const practicing = this.#figures.filter(
      (_, position) => !this.#isBot[position] && this.#practicing.has(position),
    );
    return practicing.length > 0 ? { practicing } : {};
  }

  /**
   * How long those who are ready wait for the others. Whoever practices gets more
   * time. How often somebody begins or stops does not make it any longer.
   */
  #findPatience(): number {
    const { patienceMs, practiceMs } = this.#durations;
    if (this.#isPracticeAwaited) return practiceMs;
    const untilRead = this.#practicedUntil - this.#openedAt + returnMs;
    return Math.min(practiceMs, Math.max(patienceMs, untilRead));
  }

  /** Begins as soon as the last player is ready, or has left. */
  #updateStart(): void {
    if (this.#room) return;
    const { explanationMs } = this.#durations;
    const isPracticeAwaited = [...this.#practicing].some(
      (position) => !this.#isBot[position] && !this.#ready.has(position),
    );
    if (this.#isPracticeAwaited && !isPracticeAwaited) {
      this.#practicedUntil = this.#now;
    }
    this.#isPracticeAwaited = isPracticeAwaited;
    if (this.#isBot.every(Boolean)) {
      this.#explainedAt = this.#openedAt + explanationMs;
    } else if (this.#findUnready().length > 0) {
      this.#explainedAt = this.#openedAt + this.#findPatience();
    } else this.#explainedAt = this.#now;
    // Whoever watches two bots has already waited for the player who left.
    this.#explainedAt = Math.max(this.#explainedAt, this.#now);
  }

  /** Goes on as soon as nobody wants to look at the end any longer. */
  #updateEnd(): void {
    if (!this.#end || !this.#room) return;
    if (this.#isBot.every(Boolean) || this.#findUnready().length > 0) return;
    const { step, lastStep } = this.#end;
    const earliest = Math.max(this.#room.step, step + leastRankingSteps);
    this.#end.lastStep = Math.min(lastStep, earliest);
  }

  #listPrizes(ranking: Ranking): number[] {
    const kind = this.#game.kind === "DUEL" ? "DUEL" : "MINIGAME";
    const prizes = findPrizes(kind, ranking, this.hasTeams);
    return this.#figures.map((figure) => prizes.get(figure) ?? 0);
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
    const { countdownSteps } = this.#durations;
    const isTimeUp = step - countdownSteps >= longestGameSteps;
    const isOver = rules.isOver || isTimeUp;
    if (isOver && !this.#end) {
      const ranking = rules
        .rank()
        .map((group) => group.map((position) => this.#findFigure(position)));
      const isAmongBots = this.#isBot.every(Boolean);
      const { rankingSteps, botRankingSteps } = this.#durations;
      const lastStep = step + (isAmongBots ? botRankingSteps : rankingSteps);
      this.#end = { step, plannedStep: lastStep, lastStep, ranking };
      // Whoever was ready to begin still wants to see how it ended.
      this.#ready.clear();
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
    const { countdownSteps } = this.#durations;
    return (pawns, step) => {
      // Pages stop their players as well, so that the winner can celebrate.
      const isRunning = step > countdownSteps && !this.#end;
      const gameStep = countGameSteps(step, countdownSteps);
      if (!isRunning) return idle;
      const input = steer(pawns, gameStep);
      if (input.seenStep === undefined) return input;
      // Bots count from the start signal, but a room does not.
      return { ...input, seenStep: input.seenStep + countdownSteps };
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
    const { countdownSteps } = this.#durations;
    const until = (phase: ContestPhase, lastStep: number) => ({
      phase,
      remainingMs: Math.max(0, (lastStep - step) * stepMs),
    });
    if (this.#end) return until("RANKING", this.#end.lastStep);
    if (step < countdownSteps) return until("COUNTDOWN", countdownSteps);
    return until("PLAYING", countdownSteps + longestGameSteps);
  }
}

/** A generator of its own that still follows from the first one. */
function fork(random: Random): Random {
  return createRandom(drawInteger(random, 0, 2 ** 32 - 1));
}
