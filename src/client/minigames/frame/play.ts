import type { ContestPhase, ContestView } from "../../../shared/contest.ts";
import {
  countGameSteps,
  findCount,
  waitForStart,
} from "../../../shared/minigames/countdown.ts";
import type { ClientMessage, Snapshot } from "../../../shared/messages.ts";
import { hasFallen, idle, stepsPerSecond } from "../../../shared/movement.ts";
import type { KeyInput } from "../../keyboard.ts";
import { RoomMirror } from "../../mirror.ts";
import type { MinigameRound } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { Feedback } from "./feedback.ts";

/**
 * A minigame that somebody watches, be it the game itself or the example that
 * explains it. Everything on the page only knows this much, so it shows both.
 */
export interface Play {
  readonly round: MinigameRound;
  /** The position of the own pawn, or -1 for whoever only watches. */
  readonly own: number;
  /** Now, for everything that moves. */
  readonly moment: Moment;
  /** A moment ago, for texts that would flicker otherwise. */
  readonly glance: Moment;
  /** What everybody has to notice about the current moment. */
  readonly feedback: Feedback;
  /** Calls `listener` after every frame, until the returned function is called. */
  readonly subscribe: (listener: () => void) => () => void;
}

/** Nobody can read a text that changes more often. */
const glanceMs = 250;

/** Keeps a moment for as long as it takes to read it. */
export class Glance {
  #moment: Moment;
  #takenAt = -Infinity;

  constructor(moment: Moment) {
    this.#moment = moment;
  }

  get moment(): Moment {
    return this.#moment;
  }

  /** @param now In milliseconds, on any clock */
  follow(moment: Moment, now: number): void {
    const before = this.#moment;
    // Whoever is out must not be called a leader any longer.
    const isTurningPoint =
      moment.phase !== before.phase ||
      countFallen(moment) !== countFallen(before);
    if (!isTurningPoint && now - this.#takenAt < glanceMs) return;
    this.#moment = moment;
    this.#takenAt = now;
  }
}

/**
 * A running minigame on this page. Once per frame, it turns what the server says
 * and what the player does into the moment that has to be shown. Knows neither
 * the page nor its clock.
 */
export class LivePlay implements Play {
  readonly round: MinigameRound;
  readonly own: number;
  readonly feedback: Feedback;
  readonly #mirror: RoomMirror;
  readonly #listeners = new Set<() => void>();
  readonly #glance: Glance;
  #contest: ContestView;
  #moment: Moment;

  constructor(options: {
    round: MinigameRound;
    contest: ContestView;
    own: number;
    send: (message: ClientMessage) => void;
  }) {
    const { round, contest, own, send } = options;
    this.round = round;
    this.own = own;
    this.#contest = contest;
    this.feedback = new Feedback({
      round,
      own,
      figureCount: contest.figures.length,
    });
    round.join?.(own);
    this.#mirror = new RoomMirror({
      own,
      move: waitForStart(round.move, contest.countdownSteps),
      guessInput: round.guessInput,
      adjust: (pawn, seenStep, step) =>
        round.adjust?.(
          pawn,
          countGameSteps(seenStep, contest.countdownSteps),
          countGameSteps(step, contest.countdownSteps),
        ) ?? pawn,
      send: (message) => {
        if (own >= 0) send(message);
      },
    });
    this.#moment = this.#findMoment();
    this.#glance = new Glance(this.#moment);
  }

  get moment(): Moment {
    return this.#moment;
  }

  get glance(): Moment {
    return this.#glance.moment;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  update(contest: ContestView): void {
    this.#contest = contest;
    this.round.update(contest.details, contest.privateDetails);
  }

  receive(snapshot: Snapshot, now: number): void {
    this.#mirror.receive(snapshot, now);
  }

  /** Has to be called for every frame, before anything of it is drawn. */
  advance(now: number, readInput: () => KeyInput): void {
    this.#mirror.advance(now, () => {
      const input = readInput();
      // Once it is over, everybody stops, so that the winner can celebrate.
      return this.#contest.phase === "RANKING" ? idle : input;
    });
    this.#moment = this.#findMoment();
    this.#glance.follow(this.#moment, now);
    this.feedback.update(this.#moment, now);
    for (const listener of this.#listeners) listener();
  }

  #findMoment(): Moment {
    const { round } = this;
    const { visibleSteps } = this.#mirror;
    const { countdownSteps, figures, ranking } = this.#contest;
    const step = countGameSteps(visibleSteps.own, countdownSteps);
    const seenStep = countGameSteps(visibleSteps.others, countdownSteps);
    const shown = this.#mirror.show();
    const pawns = round.arrange?.(shown) ?? shown;
    const [best = []] = ranking ?? [];
    const phase = this.#findPhase(step);
    const startsIn =
      Math.max(0, countdownSteps - visibleSteps.own) / stepsPerSecond;
    return {
      phase,
      startsIn,
      ...(phase === "COUNTDOWN" && {
        count: findCount(startsIn, countdownSteps),
      }),
      step,
      seenStep,
      // Before the countdown, no room could say where they are.
      pawns: pawns.length > 0 ? pawns : round.waitingPawns,
      winners: best.map((figure) => figures.indexOf(figure)),
    };
  }

  /** The own pawn starts a bit before the news of it arrive. */
  #findPhase(step: number): ContestPhase {
    const { phase } = this.#contest;
    return phase === "COUNTDOWN" && step > 0 ? "PLAYING" : phase;
  }
}

function countFallen({ pawns }: Moment): number {
  return pawns.filter(hasFallen).length;
}
