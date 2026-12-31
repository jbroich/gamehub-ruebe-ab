import {
  countTurfs,
  tempos,
  type BoardEvent,
  type BoardView,
  type Choice,
  type Decision,
  type DecisionKind,
  type GameRequest,
  type ShowEvent,
  type Tempo,
} from "../shared/board.ts";
import type { ContestView } from "../shared/contest.ts";
import {
  introLimitMs,
  type IntroView,
  type RoundCount,
} from "../shared/messages.ts";
import { limitPrizes } from "../shared/prizes.ts";
import { drawInteger, type Random } from "../shared/random.ts";
import { Board } from "./board.ts";
import { chooseForBot } from "./bot.ts";
import type { Contest, StartContest } from "./contest.ts";
import type { Room } from "./room.ts";

/**
 * How long a bot seems to think, if the tempo is brisk. Just long enough to see
 * what it thinks about, and short enough to still answer after it had to wait
 * whether the player comes back.
 */
const shortestThoughtMs = 500;
const longestThoughtMs = 950;
/** For what comes on top of every turn. The others wait long enough already. */
const longestSideThoughtMs = 600;

interface Seat {
  readonly figure: number;
  /** Missing if the figure belongs to a bot from the beginning to the end. */
  readonly playerId: string | undefined;
  isPlayedByBot: boolean;
}

/** How a figure did in the end. */
export interface Standing {
  /** Including the awards, each of them counts as a turf. */
  turfCount: number;
  awardCount: number;
  cash: number;
  /** Among all figures. Equal ones share the better placement. */
  placement: number;
}

/**
 * The running game from the first roll to the last payout: the board, the games
 * it asks for, and bots for every figure nobody plays. Knows no connections, it
 * is told who is away.
 */
export class Match {
  readonly #board: Board;
  readonly #seats: readonly Seat[];
  readonly #random: Random;
  readonly #startContest: StartContest;
  readonly #pace: number;
  readonly #tempo: Tempo;
  /** Until everybody has read what this is about, the board stands still. */
  #intro: { remainingMs: number; readonly ready: Set<number> } | undefined;
  /** What a bot thinks about, and until when. Everybody else has to wait. */
  #thought: { decision: Decision; until: number } | undefined;
  #contest: { request: GameRequest; game: Contest } | undefined;
  /** Who has seen enough of this step of the show after the last round. */
  #applause: { step: ShowEvent; figures: Set<number> } | undefined;
  /** The time in the game. Runs differently from the clock with another pace. */
  #now: number;
  #advancedAt: number;

  constructor(options: {
    /** Who plays which figure, by its number. Bots get the others. */
    playerIds: readonly (string | undefined)[];
    rounds: RoundCount;
    random: Random;
    startContest: StartContest;
    /** How much faster everything runs that nobody has to think about. */
    pace: number;
    /** How much time the board gives everybody. */
    tempo?: Tempo;
    /** Whether the game is explained before the first round. */
    hasIntro?: boolean;
    now: number;
  }) {
    const { playerIds, rounds, random, now, tempo = "BRISK" } = options;
    this.#board = new Board({
      figureCount: playerIds.length,
      rounds,
      random,
      now,
      tempo,
      // Otherwise it would always be whoever has opened the room.
      starter: drawInteger(random, 0, playerIds.length - 1),
    });
    this.#tempo = tempo;
    if (options.hasIntro) {
      this.#intro = { remainingMs: introLimitMs, ready: new Set() };
    }
    this.#seats = playerIds.map((playerId, figure) => ({
      figure,
      playerId,
      isPlayedByBot: playerId === undefined,
    }));
    this.#random = random;
    this.#startContest = options.startContest;
    this.#pace = options.pace;
    this.#now = this.#advancedAt = now;
  }

  /** Where the pawns of the current contest are, if it has any. */
  get room(): Room | undefined {
    return this.#contest?.game.room;
  }

  /** What the current contest tells everybody besides its pawns. */
  get contestDetails(): unknown {
    return this.#contest?.game.view.details;
  }

  /** What it tells nobody but this figure, if it takes part. */
  privateDetailsFor(figure: number): unknown {
    return this.#contest?.game.privateDetailsFor?.(figure);
  }

  /** Missing until the last round is over. By the number of the figure. */
  get standings(): Standing[] | undefined {
    const { placements } = this.#board;
    if (!placements) return undefined;
    const { figures, turfs, awards = [] } = this.#board.viewFor(0);
    return placements.map((placement, figure) => {
      const awardCount = awards.filter((award) =>
        award.figures.includes(figure),
      ).length;
      return {
        placement,
        turfCount: countTurfs(turfs, figure) + awardCount,
        awardCount,
        cash: figures[figure]?.cash ?? 0,
      };
    });
  }

  /** Whether the figure takes part in the current contest. */
  isContestant(figure: number): boolean {
    return this.#contest?.request.figures.includes(figure) ?? false;
  }

  /** Lets time pass. Has to be called regularly, and before every input. */
  advance(now: number): void {
    const elapsed = now - this.#advancedAt;
    this.#advancedAt = now;
    if (this.#intro) return this.#explain(elapsed * this.#pace);
    // However fast a test runs, people keep the time they have for a decision.
    this.#now += this.#isWaitingForPerson() ? elapsed : elapsed * this.#pace;
    this.#board.advance(this.#now);
    this.#listenToApplause();
    this.#think();
    this.#advanceContest();
  }

  /** Lets a bot play for a person, or gives the figure back at once. */
  setAway(figure: number, isAway: boolean): void {
    const seat = this.#seatOf(figure);
    if (seat.isPlayedByBot === isAway) return;
    seat.isPlayedByBot = isAway;
    if (!this.isContestant(figure)) return;
    const playerId = isAway ? undefined : seat.playerId;
    this.#contest?.game.assign({ figure, playerId });
  }

  /** Returns whether the choice was accepted. Otherwise, nothing changes. */
  decide(figure: number, kind: DecisionKind, choice: Choice): boolean {
    return this.#board.decide(figure, kind, choice);
  }

  /** Whether the last round is over, and nobody can change the outcome. */
  get isShowing(): boolean {
    return this.#board.showStep !== undefined;
  }

  /** Ends the show at once, because nobody watches it. */
  skipShow(): void {
    this.#board.skipShow();
  }

  /**
   * Somebody wants the game to begin, or the current contest, if they take part
   * in it, or the show to go on.
   */
  setReady(figure: number): void {
    if (this.#intro) {
      this.#intro.ready.add(figure);
      return;
    }
    this.#contest?.game.setReady?.(figure);
    if (!this.#board.isShowSettled) return;
    this.#applause?.figures.add(figure);
    this.#listenToApplause();
  }

  /** They try the current contest out on their own page, or stop doing so. */
  setPracticing(figure: number, isPracticing: boolean): void {
    this.#contest?.game.setPracticing?.(figure, isPracticing);
  }

  viewFor(figure: number): {
    board: BoardView;
    intro?: IntroView;
    contest?: ContestView;
  } {
    const board = this.#board.viewFor(figure);
    if (this.#intro) {
      const { remainingMs } = this.#intro;
      return { board, intro: { remainingMs, unready: this.#listReaders() } };
    }
    if (board.show) {
      const { elapsedMs, lengthMs } = board.show;
      board.show = {
        ...board.show,
        // On the clock of the page, on which the show runs.
        elapsedMs: elapsedMs / this.#pace,
        lengthMs: lengthMs / this.#pace,
        unready: this.#listWatchers(),
      };
    }
    if (!this.#contest) return { board };
    const { view } = this.#contest.game;
    const remainingMs = view.remainingMs / this.#pace;
    const privateDetails = this.privateDetailsFor(figure);
    const findCash = (position: number) =>
      board.figures[view.figures[position] ?? -1]?.cash ?? 0;
    return {
      board,
      contest: {
        ...view,
        remainingMs,
        ...(view.prizes && { prizes: limitPrizes(view.prizes, findCash) }),
        ...(privateDetails !== undefined && { privateDetails }),
      },
    };
  }

  /** What happened since the last call. */
  takeEvents(): BoardEvent[] {
    return this.#intro ? [] : this.#board.takeEvents();
  }

  /** The first turn begins once nobody reads any more, and not in between. */
  #explain(elapsedMs: number): void {
    if (!this.#intro) return;
    this.#intro.remainingMs -= elapsedMs;
    const isOver =
      this.#intro.remainingMs <= 0 || this.#listReaders().length === 0;
    if (isOver) this.#intro = undefined;
  }

  /** The show goes on once all people want that, but never because of one. */
  #listenToApplause(): void {
    const step = this.#board.showStep;
    if (this.#applause?.step !== step) {
      this.#applause = step && { step, figures: new Set() };
    }
    const hasPeople = this.#seats.some(({ isPlayedByBot }) => !isPlayedByBot);
    if (!this.#applause || !hasPeople) return;
    if (this.#listWatchers().length === 0) this.#board.shortenShow();
  }

  /** Everybody who still wants to see this step of the show. */
  #listWatchers(): number[] {
    return this.#seats
      .filter(
        ({ figure, isPlayedByBot }) =>
          !isPlayedByBot && !this.#applause?.figures.has(figure),
      )
      .map(({ figure }) => figure);
  }

  /** Everybody who has not said that they are ready. Bots know the game. */
  #listReaders(): number[] {
    return this.#seats
      .filter(
        ({ figure, isPlayedByBot }) =>
          !isPlayedByBot && !this.#intro?.ready.has(figure),
      )
      .map(({ figure }) => figure);
  }

  #isWaitingForPerson(): boolean {
    return this.#seats.some(
      ({ figure, isPlayedByBot }) =>
        !isPlayedByBot && this.#board.decisionOf(figure),
    );
  }

  #think(): void {
    const thinker = this.#seats.find(
      ({ figure, isPlayedByBot }) =>
        isPlayedByBot && this.#board.decisionOf(figure),
    );
    const decision = thinker && this.#board.decisionOf(thinker.figure);
    if (!decision) {
      // Also if a player came back in the middle of it.
      this.#thought = undefined;
      return;
    }
    if (this.#thought?.decision !== decision) {
      const view = this.#board.viewFor(thinker.figure);
      const isAside =
        ["ITEM", "KIOSK", "EXTEND"].includes(decision.kind) ||
        (decision.kind === "TURF" && (view.turn?.stepsLeft ?? 0) > 0);
      const longest = isAside ? longestSideThoughtMs : longestThoughtMs;
      const range = longest - shortestThoughtMs;
      const readingMs =
        tempos[this.#tempo].thoughtMsPerOption * decision.options.length;
      const until =
        this.#now + shortestThoughtMs + range * this.#random() + readingMs;
      this.#thought = { decision, until };
    }
    if (this.#now < this.#thought.until) return;
    const { figure } = thinker;
    const choice = chooseForBot(this.#board.viewFor(figure), this.#random);
    this.#board.decide(figure, decision.kind, choice);
  }

  #advanceContest(): void {
    const request = this.#board.requestedGame;
    if (!request) return;
    if (!this.#contest) {
      this.#contest = { request, game: this.#start(request) };
      const { hasTeams, teams } = this.#contest.game;
      if (request.kind === "STEW" && hasTeams) this.#board.announceTeams(teams);
    }
    const { game } = this.#contest;
    game.advance(this.#now);
    if (!game.ranking) return;
    this.#contest = undefined;
    if (!this.#board.finishGame(game.ranking, game.hasTeams)) {
      throw new Error(`The ranking of ${game.view.game} names other figures`);
    }
  }

  #start(request: GameRequest): Contest {
    const seats = request.figures.map((figure) => this.#seatOf(figure));
    const game = this.#startContest({
      request,
      // Also names those who are away. They may come back during the contest,
      // and a room has to know from the start who may ever control a pawn.
      contestants: seats.map(({ figure, playerId }) => ({ figure, playerId })),
      random: this.#random,
      now: this.#now,
    });
    for (const { figure, playerId, isPlayedByBot } of seats) {
      if (playerId && isPlayedByBot) {
        game.assign({ figure, playerId: undefined });
      }
    }
    return game;
  }

  #seatOf(figure: number): Seat {
    const seat = this.#seats[figure];
    if (!seat) throw new Error(`There is no figure ${figure}`);
    return seat;
  }
}
