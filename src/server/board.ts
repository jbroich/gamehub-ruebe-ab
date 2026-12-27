import {
  districtMap,
  rules,
  type BoardEvent,
  type BoardMap,
  type BoardPhase,
  type BoardView,
  type Choice,
  type Decision,
  type DecisionKind,
  type GameRequest,
} from "../shared/board.ts";
import type { Pad } from "../shared/map.ts";
import { drawFrom, drawInteger, type Random } from "../shared/random.ts";
import { Schedule } from "./schedule.ts";

interface OpenDecision {
  decision: Decision;
  endsAt: number;
  /** Returns whether the choice was one of the options. */
  choose: (choice: Choice) => boolean;
}

interface Figure {
  readonly number: number;
  pad: number;
  cash: number;
  dice: readonly [number, number];
  /** Secret until everyone has picked. */
  picked: number | undefined;
  stepsLeft: number;
  open: OpenDecision | undefined;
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
  /** Whose pad still has to take effect in this round. */
  #stops: { figure: Figure; pad: number }[] = [];
  #game:
    | { request: GameRequest; end: (placements: Map<number, number>) => void }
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
      dice: [1, 1],
      picked: undefined,
      stepsLeft: 0,
      open: undefined,
    }));
    this.#startRound();
  }

  /** Lets time pass. Has to be called regularly, and before every input. */
  advance(now: number): void {
    this.#schedule.advance(now);
  }

  /** What the figure has to decide right now. */
  decisionOf(figure: number): Decision | undefined {
    return this.#figures[figure]?.open?.decision;
  }

  /**
   * Returns whether the choice was accepted. The kind is part of the answer,
   * because one that arrives too late must not count for the next question.
   */
  decide(figure: number, kind: DecisionKind, choice: Choice): boolean {
    const open = this.#figures[figure]?.open;
    return open?.decision.kind === kind && open.choose(choice);
  }

  /** The game whose ranking the board needs before it can go on. */
  get requestedGame(): GameRequest | undefined {
    return this.#game?.request;
  }

  /** Returns whether the ranking fits the requested game. */
  finishGame(ranking: Ranking): boolean {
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
    game.end(placementsIn(ranking));
    return true;
  }

  /** The placement of every figure, once the last round is over. */
  get placements(): readonly number[] | undefined {
    return this.#placements;
  }

  /** What happened since the last call. Contains nothing secret. */
  takeEvents(): BoardEvent[] {
    const events = this.#events;
    this.#events = [];
    return events;
  }

  viewFor(figure: number): BoardView {
    const viewer = this.#find(figure);
    return {
      you: viewer.number,
      round: this.#round,
      rounds: this.#rounds,
      phase: this.#phase,
      figures: this.#figures.map((other) => ({
        pad: other.pad,
        cash: other.cash,
        picked:
          other === viewer || this.#phase !== "ROLL" ? other.picked : undefined,
        stepsLeft: other.stepsLeft,
        deciding: other.open?.decision.kind,
        placement: this.#placements?.[other.number],
      })),
      turfs: Array.from(this.#turfs, ([pad, turf]) => ({
        pad,
        owner: turf.owner.number,
        takeoverPrice: turf.paid + rules.takeoverSurcharge,
      })),
      decision: viewer.open && {
        ...viewer.open.decision,
        remainingMs: viewer.open.endsAt - this.#schedule.now,
      },
      game: this.#game?.request,
    };
  }

  #startRound(): void {
    this.#round++;
    this.#phase = "ROLL";
    this.#events.push({ type: "ROUND_STARTED", round: this.#round });
    for (const figure of this.#figures) {
      const dice = [this.#rollDie(), this.#rollDie()] as const;
      figure.dice = dice;
      figure.picked = undefined;
      this.#ask(
        figure,
        { kind: "DIE", options: dice, fallback: Math.max(...dice) },
        (die) => {
          figure.picked = die;
          if (this.#figures.every(({ picked }) => picked !== undefined)) {
            this.#startWalk();
          }
        },
        rules.pickLimitMs,
      );
    }
  }

  #rollDie(): number {
    return drawInteger(this.#random, 1, rules.dieFaces);
  }

  #startWalk(): void {
    this.#phase = "WALK";
    const figures = this.#figuresInOrder();
    for (const figure of figures) {
      const { number, dice, picked = 0 } = figure;
      figure.stepsLeft = picked;
      this.#events.push({ type: "ROLLED", figure: number, dice, picked });
    }
    this.#schedule.after(rules.pauseMs, () => {
      for (const figure of figures) this.#walkOn(figure);
    });
  }

  #walkOn(figure: Figure): void {
    const ways = this.#padAt(figure.pad).next.map(({ to }) => to);
    const [firstWay] = ways;
    if (firstWay === undefined) {
      throw new Error(`No way leads on from pad ${figure.pad}`);
    }
    if (ways.length === 1) {
      this.#step(figure, firstWay);
      return;
    }
    this.#ask(
      figure,
      { kind: "WAY", options: ways, fallback: firstWay },
      (way) => this.#step(figure, way),
    );
  }

  #step(figure: Figure, to: number): void {
    this.#events.push({
      type: "STEPPED",
      figure: figure.number,
      from: figure.pad,
      to,
    });
    figure.pad = to;
    figure.stepsLeft--;
    this.#collectToll(figure);
    if (figure.stepsLeft > 0) {
      this.#schedule.after(rules.stepMs, () => this.#walkOn(figure));
    } else if (this.#figures.every(({ stepsLeft }) => stepsLeft === 0)) {
      this.#startPads();
    }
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

  #startPads(): void {
    this.#phase = "PADS";
    // Remembered now, because a swap must neither take the pad from someone
    // who walked there nor hand them the effect of another one.
    this.#stops = this.#figuresInOrder().map((figure) => ({
      figure,
      pad: figure.pad,
    }));
    this.#continuePads();
  }

  #continuePads(): void {
    this.#schedule.after(rules.pauseMs, () => {
      const stop = this.#stops.shift();
      if (stop) this.#applyPad(stop.figure, stop.pad);
      else this.#startMinigame();
    });
  }

  /** Every pad has to call `#continuePads` once it is done. */
  #applyPad(figure: Figure, pad: number): void {
    switch (this.#padAt(pad).kind) {
      case "CASH":
        return this.#findCash(figure, pad);
      case "TURF":
        return this.#offerTurf(figure, pad);
      case "SWAP":
        return this.#offerSwap(figure);
      case "DUEL":
        return this.#offerDuel(figure);
      case "TRAP":
        return this.#springTrap(figure, pad);
    }
  }

  #findCash(figure: Figure, pad: number): void {
    const amount = rules.cashPadGain;
    figure.cash += amount;
    this.#events.push({
      type: "CASH_FOUND",
      figure: figure.number,
      pad,
      amount,
    });
    this.#continuePads();
  }

  #offerTurf(figure: Figure, pad: number): void {
    const turf = this.#turfs.get(pad);
    const price = turf ? turf.paid + rules.takeoverSurcharge : rules.turfPrice;
    if (turf?.owner === figure || figure.cash < price) {
      this.#continuePads();
      return;
    }
    this.#ask(
      figure,
      { kind: "TURF", options: [pad, "PASS"], fallback: "PASS", price },
      (choice) => {
        if (choice !== "PASS") this.#takeTurf(figure, pad, price);
        this.#continuePads();
      },
    );
  }

  #takeTurf(figure: Figure, pad: number, price: number): void {
    const previousOwner = this.#turfs.get(pad)?.owner;
    figure.cash -= price;
    this.#turfs.set(pad, { owner: figure, paid: price });
    const taken = { figure: figure.number, pad, price };
    this.#events.push(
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
      if (other) {
        const from = figure.pad;
        const to = other.pad;
        figure.pad = to;
        other.pad = from;
        this.#events.push({
          type: "SWAPPED",
          figure: figure.number,
          other: other.number,
          from,
          to,
        });
      }
      this.#continuePads();
    });
  }

  #offerDuel(challenger: Figure): void {
    this.#askForOther(challenger, "DUEL", (opponent) => {
      if (opponent) this.#startDuel(challenger, opponent);
      else this.#continuePads();
    });
  }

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
          this.#events.push({ type: "DUEL_DRAWN", ...pair });
        } else {
          const hasWon = placements.get(pair.challenger) === 1;
          const winner = hasWon ? challenger : opponent;
          const loser = hasWon ? opponent : challenger;
          this.#events.push({
            type: "DUEL_WON",
            winner: winner.number,
            loser: loser.number,
            amount: transferCash(loser, winner, rules.duelStake),
          });
        }
        this.#continuePads();
      },
    };
  }

  #springTrap(figure: Figure, pad: number): void {
    const { area } = this.#padAt(pad);
    const from = figure.pad;
    const to = drawFrom(
      this.#random,
      this.#map.trapTargets.filter(
        (target) => this.#padAt(target).area !== area,
      ),
    );
    figure.pad = to;
    this.#events.push({ type: "TRAPPED", figure: figure.number, from, to });
    this.#continuePads();
  }

  #startMinigame(): void {
    this.#phase = "MINIGAME";
    this.#events.push({ type: "MINIGAME_STARTED" });
    this.#game = {
      request: {
        kind: "MINIGAME",
        figures: this.#figures.map(({ number }) => number),
      },
      end: (placements) => {
        const payouts = rules.payouts.find(
          ({ length }) => length === placements.size,
        );
        for (const [number, placement] of placements) {
          const amount = payouts?.[placement - 1] ?? 0;
          this.#find(number).cash += amount;
          this.#events.push({
            type: "PAID_OUT",
            figure: number,
            placement,
            amount,
          });
        }
        if (this.#round < this.#rounds) this.#startRound();
        else this.#finish();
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
    proceed: (other: Figure | undefined) => void,
  ): void {
    const others = this.#figures
      .filter((other) => other !== figure)
      .map(({ number }) => number);
    this.#ask(
      figure,
      { kind, options: [...others, "PASS"], fallback: "PASS" },
      (choice) => proceed(choice === "PASS" ? undefined : this.#find(choice)),
    );
  }

  /** Goes on with the choice of the player, or without them after a while. */
  #ask<Option extends Choice>(
    figure: Figure,
    decision: Decision<Option>,
    proceed: (option: Option) => void,
    limitMs: number = rules.decisionLimitMs,
  ): void {
    const close = (option: Option) => {
      this.#schedule.cancel(timeout);
      figure.open = undefined;
      proceed(option);
    };
    const timeout = this.#schedule.after(limitMs, () =>
      close(decision.fallback),
    );
    figure.open = {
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

  /** Whoever comes first in one round comes last in the next one. */
  #figuresInOrder(): Figure[] {
    const first = (this.#round - 1) % this.#figures.length;
    return [...this.#figures.slice(first), ...this.#figures.slice(0, first)];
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

/** Equal figures share the better place, the places behind it stay empty. */
function placementsIn(ranking: Ranking): Map<number, number> {
  const placements = new Map<number, number>();
  for (const group of ranking) {
    const placement = placements.size + 1;
    for (const figure of group) placements.set(figure, placement);
  }
  return placements;
}
