import {
  districtMap,
  rules,
  watchMs,
  type BoardEvent,
  type BoardMap,
  type BoardPhase,
  type BoardView,
  type Choice,
  type Decision,
  type DecisionKind,
  type Dice,
  type GameRequest,
} from "../shared/board.ts";
import type { Pad } from "../shared/map.ts";
import { drawFrom, drawInteger, type Random } from "../shared/random.ts";
import { Schedule } from "./schedule.ts";

interface OpenDecision {
  figure: Figure;
  decision: Decision;
  endsAt: number;
  /** Returns whether the choice was one of the options. */
  choose: (choice: Choice) => boolean;
}

interface Figure {
  readonly number: number;
  pad: number;
  cash: number;
}

interface Turn {
  readonly figure: Figure;
  dice: Dice | undefined;
  picked: number | undefined;
  stepsLeft: number;
}

interface Turf {
  owner: Figure;
  paid: number;
}

/** The figures from best to worst. Those who are equal share a group. */
export type Ranking = readonly (readonly number[])[];

/**
 * The rules of the board, without knowing any network, clock or minigame.
 *
 * Players and figures are the same here: a figure is known by its number, and
 * whoever plays it, person or bot, answers its decisions.
 */
export class Board {
  readonly #map: BoardMap;
  readonly #rounds: number;
  readonly #random: Random;
  readonly #schedule: Schedule;
  readonly #figures: readonly Figure[];
  /** By the number of the pad, so a turf cannot have two owners. */
  readonly #turfs = new Map<number, Turf>();
  #round = 0;
  #phase: BoardPhase = "ROLL";
  /** All figures, whoever begins this round comes first. */
  #order: readonly Figure[] = [];
  /** Who still has to wait for their turn in this round. */
  #upcoming: Figure[] = [];
  #turn: Turn | undefined;
  /** Only whoever has the turn ever has to decide something. */
  #open: OpenDecision | undefined;
  #game:
    | {
        request: GameRequest;
        end: (placements: Map<number, number>, hasTeams: boolean) => void;
      }
    | undefined;
  #placements: readonly number[] | undefined;
  #events: BoardEvent[] = [];

  constructor(options: {
    figureCount: number;
    rounds: (typeof rules.roundChoices)[number];
    random: Random;
    /** The time at which the first round starts. */
    now: number;
    map?: BoardMap;
  }) {
    const { figureCount, rounds, random, now, map = districtMap } = options;
    if (
      !Number.isInteger(figureCount) ||
      figureCount < rules.fewestFigures ||
      figureCount > rules.mostFigures
    ) {
      throw new RangeError(`${figureCount} figures cannot play`);
    }
    if (!rules.roundChoices.includes(rounds)) {
      throw new RangeError(`A game cannot have ${rounds} rounds`);
    }
    this.#map = map;
    this.#rounds = rounds;
    this.#random = random;
    this.#schedule = new Schedule(now);
    this.#figures = Array.from({ length: figureCount }, (_, number) => ({
      number,
      pad: map.startPad,
      cash: rules.startCash,
    }));
    this.#startRound();
  }

  /** Lets time pass. Has to be called regularly, and before every input. */
  advance(now: number): void {
    this.#schedule.advance(now);
  }

  /** What the figure has to decide right now. */
  decisionOf(figure: number): Decision | undefined {
    return this.#openFor(figure)?.decision;
  }

  /**
   * Returns whether the choice was accepted. The kind is part of the answer,
   * because one that arrives too late must not count for the next question.
   */
  decide(figure: number, kind: DecisionKind, choice: Choice): boolean {
    const open = this.#openFor(figure);
    return open?.decision.kind === kind && open.choose(choice);
  }

  /** The game whose ranking the board needs before it can go on. */
  get requestedGame(): GameRequest | undefined {
    return this.#game?.request;
  }

  /**
   * Returns whether the ranking fits the requested game.
   * @param hasTeams Whether its groups are teams, and not just equally good.
   */
  finishGame(ranking: Ranking, hasTeams = false): boolean {
    const game = this.#game;
    if (!game) return false;
    const ranked = ranking.flat();
    const { figures } = game.request;
    if (
      ranked.length !== figures.length ||
      !figures.every((figure) => ranked.includes(figure))
    ) {
      return false;
    }
    this.#game = undefined;
    game.end(placementsIn(ranking, hasTeams), hasTeams);
    return true;
  }

  /** The placement of every figure, once the last round is over. */
  get placements(): readonly number[] | undefined {
    return this.#placements;
  }

  /** What happened since the last call. */
  takeEvents(): BoardEvent[] {
    const events = this.#events;
    this.#events = [];
    return events;
  }

  viewFor(figure: number): BoardView {
    const viewer = this.#find(figure);
    const open = this.#openFor(figure);
    return {
      you: viewer.number,
      round: this.#round,
      rounds: this.#rounds,
      phase: this.#phase,
      order: this.#order.map(({ number }) => number),
      turn: this.#turn && {
        ...this.#turn,
        figure: this.#turn.figure.number,
        deciding: this.#open?.decision.kind,
      },
      figures: this.#figures.map((other) => ({
        pad: other.pad,
        cash: other.cash,
        placement: this.#placements?.[other.number],
      })),
      turfs: Array.from(this.#turfs, ([pad, turf]) => ({
        pad,
        owner: turf.owner.number,
        takeoverPrice: turf.paid + rules.takeoverSurcharge,
      })),
      decision: open && {
        ...open.decision,
        remainingMs: open.endsAt - this.#schedule.now,
      },
      game: this.#game?.request,
    };
  }

  #openFor(figure: number): OpenDecision | undefined {
    return this.#open?.figure.number === figure ? this.#open : undefined;
  }

  /** Goes on as soon as everybody has seen what happened. */
  #show(event: BoardEvent, proceed: () => void): void {
    this.#events.push(event);
    this.#schedule.after(watchMs[event.type], proceed);
  }

  #startRound(): void {
    this.#round++;
    this.#events.push({ type: "ROUND_STARTED", round: this.#round });
    this.#order = this.#arrangeOrder();
    this.#upcoming = [...this.#order];
    this.#startNextTurn();
  }

  /** Whoever comes first in one round comes last in the next one. */
  #arrangeOrder(): Figure[] {
    const first = (this.#round - 1) % this.#figures.length;
    return [...this.#figures.slice(first), ...this.#figures.slice(0, first)];
  }

  /** Shows the last thing that happens in a turn. */
  #endTurn(event: BoardEvent): void {
    this.#show(event, () => this.#startNextTurn());
  }

  #startNextTurn(): void {
    const figure = this.#upcoming.shift();
    if (!figure) {
      this.#startMinigame();
      return;
    }
    this.#phase = "ROLL";
    const turn: Turn = {
      figure,
      dice: undefined,
      picked: undefined,
      stepsLeft: 0,
    };
    this.#turn = turn;
    this.#show({ type: "TURN_STARTED", figure: figure.number }, () =>
      this.#roll(turn),
    );
  }

  #roll(turn: Turn): void {
    const dice: Dice = [this.#rollDie(), this.#rollDie()];
    turn.dice = dice;
    this.#show({ type: "ROLLED", figure: turn.figure.number, dice }, () =>
      this.#ask(
        turn.figure,
        { kind: "DIE", options: dice, fallback: Math.max(...dice) },
        (die) => this.#pickDie(turn, die),
      ),
    );
  }

  #rollDie(): number {
    return drawInteger(this.#random, 1, rules.dieFaces);
  }

  #pickDie(turn: Turn, die: number): void {
    this.#phase = "WALK";
    turn.picked = turn.stepsLeft = die;
    this.#show({ type: "PICKED", figure: turn.figure.number, die }, () =>
      this.#walkOn(turn),
    );
  }

  #walkOn(turn: Turn): void {
    const { figure } = turn;
    const ways = this.#padAt(figure.pad).next.map(({ to }) => to);
    const [firstWay] = ways;
    if (firstWay === undefined) {
      throw new Error(`No way leads on from pad ${figure.pad}`);
    }
    if (ways.length === 1) {
      this.#step(turn, firstWay);
      return;
    }
    this.#ask(
      figure,
      { kind: "WAY", options: ways, fallback: firstWay },
      (way) => this.#step(turn, way),
    );
  }

  #step(turn: Turn, to: number): void {
    const { figure } = turn;
    const from = figure.pad;
    figure.pad = to;
    turn.stepsLeft--;
    this.#show({ type: "STEPPED", figure: figure.number, from, to }, () => {
      if (turn.stepsLeft > 0) this.#walkOn(turn);
      else this.#arrive(figure);
    });
    this.#collectToll(figure);
  }

  #collectToll(figure: Figure): void {
    const owner = this.#turfs.get(figure.pad)?.owner;
    if (!owner || owner === figure) return;
    this.#events.push({
      type: "TOLL_PAID",
      figure: figure.number,
      owner: owner.number,
      pad: figure.pad,
      amount: transferCash(figure, owner, rules.toll),
    });
  }

  #arrive(figure: Figure): void {
    this.#phase = "PAD";
    this.#schedule.after(rules.arrivalMs, () => this.#applyPad(figure));
  }

  #applyPad(figure: Figure): void {
    switch (this.#padAt(figure.pad).kind) {
      case "CASH":
        return this.#findCash(figure);
      case "TURF":
        return this.#offerTurf(figure);
      case "SWAP":
        return this.#offerSwap(figure);
      case "DUEL":
        return this.#offerDuel(figure);
      case "TRAP":
        return this.#springTrap(figure);
    }
  }

  #findCash(figure: Figure): void {
    const amount = rules.cashPadGain;
    figure.cash += amount;
    const { number, pad } = figure;
    this.#endTurn({ type: "CASH_FOUND", figure: number, pad, amount });
  }

  #offerTurf(figure: Figure): void {
    const { number, pad } = figure;
    const turf = this.#turfs.get(pad);
    const price = turf ? turf.paid + rules.takeoverSurcharge : rules.turfPrice;
    if (turf?.owner === figure) {
      this.#endTurn({ type: "OWN_TURF_VISITED", figure: number, pad });
      return;
    }
    if (figure.cash < price) {
      this.#endTurn({ type: "TURF_TOO_EXPENSIVE", figure: number, pad, price });
      return;
    }
    this.#ask(
      figure,
      { kind: "TURF", options: [pad, "PASS"], fallback: "PASS", price },
      (choice) => {
        if (choice !== "PASS") this.#takeTurf(figure, pad, price);
        else this.#endTurn({ type: "PASSED", figure: number, kind: "TURF" });
      },
    );
  }

  #takeTurf(figure: Figure, pad: number, price: number): void {
    const previousOwner = this.#turfs.get(pad)?.owner;
    figure.cash -= price;
    this.#turfs.set(pad, { owner: figure, paid: price });
    const taken = { figure: figure.number, pad, price };
    this.#endTurn(
      previousOwner
        ? {
            type: "TURF_TAKEN_OVER",
            ...taken,
            previousOwner: previousOwner.number,
          }
        : { type: "TURF_CLAIMED", ...taken },
    );
  }

  #offerSwap(figure: Figure): void {
    this.#askForOther(figure, "SWAP", (other) => {
      const from = figure.pad;
      const to = other.pad;
      figure.pad = to;
      other.pad = from;
      const pair = { figure: figure.number, other: other.number };
      this.#endTurn({ type: "SWAPPED", ...pair, from, to });
    });
  }

  #offerDuel(challenger: Figure): void {
    this.#askForOther(challenger, "DUEL", (opponent) =>
      this.#startDuel(challenger, opponent),
    );
  }

  /** The turn goes on once the duel is decided, however long that takes. */
  #startDuel(challenger: Figure, opponent: Figure): void {
    const pair = {
      challenger: challenger.number,
      opponent: opponent.number,
    };
    this.#events.push({ type: "DUEL_STARTED", ...pair });
    this.#game = {
      request: { kind: "DUEL", figures: [pair.challenger, pair.opponent] },
      end: (placements) => {
        const isDraw =
          placements.get(pair.challenger) === placements.get(pair.opponent);
        if (isDraw) {
          this.#endTurn({ type: "DUEL_DRAWN", ...pair });
          return;
        }
        const hasWon = placements.get(pair.challenger) === 1;
        const winner = hasWon ? challenger : opponent;
        const loser = hasWon ? opponent : challenger;
        this.#endTurn({
          type: "DUEL_WON",
          winner: winner.number,
          loser: loser.number,
          amount: transferCash(loser, winner, rules.duelStake),
        });
      },
    };
  }

  #springTrap(figure: Figure): void {
    const from = figure.pad;
    const { area } = this.#padAt(from);
    const to = drawFrom(
      this.#random,
      this.#map.trapTargets.filter(
        (target) => this.#padAt(target).area !== area,
      ),
    );
    figure.pad = to;
    this.#endTurn({ type: "TRAPPED", figure: figure.number, from, to });
  }

  #startMinigame(): void {
    this.#phase = "MINIGAME";
    this.#turn = undefined;
    this.#events.push({ type: "MINIGAME_STARTED" });
    this.#game = {
      request: {
        kind: "MINIGAME",
        figures: this.#figures.map(({ number }) => number),
      },
      end: (placements, hasTeams) => {
        const payouts = findPayouts(placements, hasTeams);
        for (const [number, placement] of placements) {
          const amount = payouts[placement - 1] ?? 0;
          this.#find(number).cash += amount;
          this.#events.push({
            type: "PAID_OUT",
            figure: number,
            placement,
            amount,
          });
        }
        this.#schedule.after(watchMs.PAID_OUT, () => {
          if (this.#round < this.#rounds) this.#startRound();
          else this.#finish();
        });
      },
    };
  }

  #finish(): void {
    this.#phase = "FINISHED";
    const scores = this.#figures.map((figure) => ({
      cash: figure.cash,
      turfCount: Array.from(this.#turfs.values()).filter(
        ({ owner }) => owner === figure,
      ).length,
    }));
    const placements = scores.map(
      (own) =>
        1 +
        scores.filter(
          (other) =>
            other.turfCount > own.turfCount ||
            (other.turfCount === own.turfCount && other.cash > own.cash),
        ).length,
    );
    this.#placements = placements;
    this.#events.push({ type: "FINISHED", placements });
  }

  #askForOther(
    figure: Figure,
    kind: "SWAP" | "DUEL",
    proceed: (other: Figure) => void,
  ): void {
    const others = this.#figures
      .filter((other) => other !== figure)
      .map(({ number }) => number);
    this.#ask(
      figure,
      { kind, options: [...others, "PASS"], fallback: "PASS" },
      (choice) => {
        if (choice !== "PASS") proceed(this.#find(choice));
        else this.#endTurn({ type: "PASSED", figure: figure.number, kind });
      },
    );
  }

  /** Goes on with the choice of the player, or without them after a while. */
  #ask<Option extends Choice>(
    figure: Figure,
    decision: Decision<Option>,
    proceed: (option: Option) => void,
  ): void {
    const close = (option: Option) => {
      this.#schedule.cancel(timeout);
      this.#open = undefined;
      proceed(option);
    };
    const timeout = this.#schedule.after(rules.decisionLimitMs, () =>
      close(decision.fallback),
    );
    this.#open = {
      figure,
      decision,
      endsAt: timeout.at,
      choose: (choice) => {
        const option = decision.options.find((option) => option === choice);
        if (option === undefined) return false;
        close(option);
        return true;
      },
    };
  }

  #find(number: number): Figure {
    const figure = this.#figures[number];
    if (!figure) throw new Error(`There is no figure ${number}`);
    return figure;
  }

  #padAt(number: number): Pad {
    const pad = this.#map.pads[number];
    if (!pad) throw new Error(`There is no pad ${number}`);
    return pad;
  }
}

/** Nobody can pay more than they have. Returns what was really paid. */
function transferCash(from: Figure, to: Figure, amount: number): number {
  const paid = Math.min(amount, from.cash);
  from.cash -= paid;
  to.cash += paid;
  return paid;
}

/**
 * Equal figures share the better place, the places behind it stay empty. Teams
 * are first or second, no matter how many figures they have.
 */
function placementsIn(
  ranking: Ranking,
  hasTeams: boolean,
): Map<number, number> {
  const placements = new Map<number, number>();
  for (const [index, group] of ranking.entries()) {
    const placement = hasTeams ? index + 1 : placements.size + 1;
    for (const figure of group) placements.set(figure, placement);
  }
  return placements;
}

/** What the first place gets, the second one and so on. */
function findPayouts(
  placements: Map<number, number>,
  hasTeams: boolean,
): readonly number[] {
  if (!hasTeams) {
    return rules.payouts.find(({ length }) => length === placements.size) ?? [];
  }
  const { winner, loser } = rules.teamPayouts;
  const isDraw = [...placements.values()].every((placement) => placement === 1);
  return isDraw ? [(winner + loser) / 2] : [winner, loser];
}
