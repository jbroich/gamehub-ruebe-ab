import {
  awardKinds,
  countTurfs,
  districtMap,
  itemKinds,
  rules,
  tempos,
  tollOf,
  waitMsOf,
  type AwardKind,
  type AwardView,
  type BoardEvent,
  type BoardMap,
  type BoardPhase,
  type BoardView,
  type Choice,
  type Decision,
  type DecisionKind,
  type Dice,
  type GameRequest,
  type ItemKind,
  type PlaceView,
  type ShowEvent,
  type ShowView,
  type Teams,
  type Tempo,
} from "../shared/board.ts";
import type { Pad } from "../shared/map.ts";
import { findPrizes, placementsIn, type Ranking } from "../shared/prizes.ts";
import { drawFrom, drawInteger, type Random } from "../shared/random.ts";
import { type Appointment, Schedule } from "./schedule.ts";
import { groupByPlacement, planShow } from "./show.ts";

export type { Ranking };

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
  /** Never the same one twice. */
  readonly items: Set<ItemKind>;
  /** Glued to its pad until its next turn is over. */
  isStuck: boolean;
  /** Who it has put its cash on for the next minigame. */
  bet: Figure | undefined;
  readonly tally: Record<AwardKind, number>;
}

interface Turn {
  readonly figure: Figure;
  dice: Dice | undefined;
  picked: number | undefined;
  stepsLeft: number;
  /** Because of a cart or glue */
  isWithoutDice?: true;
}

interface Turf {
  owner: Figure;
  /** All that its owner has put into it, including the watchtower. */
  paid: number;
  isExtended: boolean;
  /** The last round in which nobody may take it over. 0 without a padlock. */
  lockedUntil: number;
}

/** One step of the show after the last round. */
interface Scene {
  readonly event: ShowEvent;
  readonly startedAt: number;
  /** As planned. Everybody together may end it earlier. */
  readonly lengthMs: number;
  end: Appointment;
}

/** What happens after somebody was asked about the turf they stand on. */
interface Offer {
  /** Whether there are steps left to walk afterwards. */
  isPassing: boolean;
  refuse: () => void;
  end: (event: BoardEvent) => void;
}

/**
 * The rules of the board, without knowing any network, clock or minigame.
 *
 * Players and figures are the same here: a figure is known by its number, and
 * whoever plays it, person or bot, answers its decisions.
 */
export class Board {
  readonly #map: BoardMap;
  readonly #rounds: number;
  readonly #tempo: Tempo;
  readonly #random: Random;
  readonly #stock: readonly ItemKind[];
  readonly #schedule: Schedule;
  readonly #figures: readonly Figure[];
  /** Who begins the first round. */
  readonly #starter: number;
  /** By the number of the pad, so a turf cannot have two owners. */
  readonly #turfs = new Map<number, Turf>();
  /** Who has left soap there, by the number of the pad. */
  readonly #soaps = new Map<number, Figure>();
  #round = 0;
  /** The last round in which somebody stopped at the pot. */
  #stewRound = 0;
  #phase: BoardPhase = "ROLL";
  /** All figures, whoever begins this round comes first. */
  #order: readonly Figure[] = [];
  /** Who still has to wait for their turn in this round. */
  #upcoming: Figure[] = [];
  #turn: Turn | undefined;
  /** The toll for the pad on which whoever has the turn stands right now. */
  #paidToll = 0;
  /** Only whoever has the turn ever has to decide something. */
  #open: OpenDecision | undefined;
  #game:
    | {
        request: GameRequest;
        end: (ranking: Ranking, hasTeams: boolean) => void;
      }
    | undefined;
  #placements: readonly number[] | undefined;
  /** Empty until the last round is over. */
  readonly #awards: AwardView[] = [];
  /** Everything that is still to come after the last round. */
  #upcomingSteps: ShowEvent[] = [];
  #scene: Scene | undefined;
  /** The last place comes first. */
  #revealed: PlaceView[] = [];
  #events: BoardEvent[] = [];

  constructor(options: {
    figureCount: number;
    rounds: (typeof rules.roundChoices)[number];
    random: Random;
    /** The time at which the first round starts. */
    now: number;
    /** Who begins the first round. The first figure, if nobody was drawn. */
    starter?: number;
    map?: BoardMap;
    /** What the kiosk has at all. Usually everything there is. */
    stock?: readonly ItemKind[];
    tempo?: Tempo;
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
    this.#tempo = options.tempo ?? "BRISK";
    this.#random = random;
    this.#starter = options.starter ?? 0;
    this.#stock = options.stock ?? itemKinds;
    this.#schedule = new Schedule(now);
    this.#figures = Array.from({ length: figureCount }, (_, number) => ({
      number,
      pad: map.startPad,
      cash: rules.startCash,
      items: new Set(),
      isStuck: false,
      bet: undefined,
      tally: {
        MINIGAMES_WON: 0,
        TRAPS: 0,
        TOLL_PAID: 0,
        DUELS: 0,
        STEPS: 0,
        KIOSK_CASH: 0,
      },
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
    game.end(ranking, hasTeams);
    return true;
  }

  /**
   * Has to be called as soon as the teams of a `STEW` are known, so that
   * everybody hears who is with whom.
   * @param teams Missing if nobody may know them.
   */
  announceTeams(teams?: Teams): void {
    const { kind, leader = 0 } = this.#game?.request ?? {};
    if (kind !== "STEW") throw new Error("Nobody asked for teams");
    this.#events.push({
      type: "TEAMS_DRAWN",
      figure: leader,
      ...(teams && {
        teams: [
          ...teams.filter((team) => team.includes(leader)),
          ...teams.filter((team) => !team.includes(leader)),
        ],
      }),
    });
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
    const others = open ? undefined : this.#open;
    return {
      you: viewer.number,
      round: this.#round,
      rounds: this.#rounds,
      tempo: this.#tempo,
      phase: this.#phase,
      ...(this.#isStewEaten && { isStewEaten: true as const }),
      order: this.#order.map(({ number }) => number),
      turn: this.#turn && {
        ...this.#turn,
        figure: this.#turn.figure.number,
        deciding: this.#open?.decision.kind,
      },
      figures: this.#figures.map((other) => ({
        pad: other.pad,
        cash: other.cash,
        ...(other.items.size > 0 && { items: [...other.items] }),
        ...(other.isStuck && { isStuck: true as const }),
        ...(other.bet && { bet: other.bet.number }),
        placement: this.#placements?.[other.number],
      })),
      turfs: Array.from(this.#turfs, ([pad, turf]) => ({
        pad,
        owner: turf.owner.number,
        takeoverPrice: turf.paid + rules.takeoverSurcharge,
        ...this.#stateOf(turf),
      })),
      ...(this.#soaps.size > 0 && { soaps: [...this.#soaps.keys()] }),
      ...(this.#scene && { show: this.#describeShow(this.#scene) }),
      ...(this.#awards.length > 0 && { awards: [...this.#awards] }),
      ...(this.#phase === "FINISHED" && {
        tallies: this.#figures.map(({ tally }) => ({ ...tally })),
      }),
      decision: open && {
        ...open.decision,
        remainingMs: open.endsAt - this.#schedule.now,
      },
      ...(others && {
        othersDecision: {
          ...others.decision,
          figure: others.figure.number,
          remainingMs: others.endsAt - this.#schedule.now,
        },
      }),
      game: this.#game?.request,
    };
  }

  #openFor(figure: number): OpenDecision | undefined {
    return this.#open?.figure.number === figure ? this.#open : undefined;
  }

  /** Goes on as soon as everybody has seen what happened. */
  #show(event: BoardEvent, proceed: () => void): void {
    this.#events.push(event);
    this.#schedule.after(waitMsOf(event, this.#tempo), proceed);
  }

  /** The same for what takes no time at all if the tempo is brisk. */
  #mention(event: BoardEvent, proceed: () => void): void {
    if (waitMsOf(event, this.#tempo) > 0) return this.#show(event, proceed);
    this.#events.push(event);
    proceed();
  }

  #startRound(): void {
    this.#round++;
    this.#phase = "ROLL";
    this.#order = this.#arrangeOrder();
    this.#upcoming = [...this.#order];
    const isLast = this.#round === this.#rounds;
    this.#mention(
      {
        type: "ROUND_STARTED",
        round: this.#round,
        ...(isLast && { isLast }),
      },
      () => {
        if (this.#round === 1) this.#dealTurf(0, this.#map.homes);
        else this.#startNextTurn();
      },
    );
  }

  /**
   * Nobody begins with empty hands, and everybody sees at once what a turf is.
   * It counts as if its owner had paid the usual price. One figure comes after
   * the other, so that everybody can see who gets which one.
   */
  #dealTurf(figure: number, homes: readonly number[]): void {
    const owner = this.#figures[figure];
    if (!owner || homes.length === 0) return this.#startNextTurn();
    const pad = drawFrom(this.#random, homes);
    this.#turfs.set(pad, {
      owner,
      paid: rules.turfPrice,
      isExtended: false,
      lockedUntil: 0,
    });
    this.#show({ type: "TURF_DEALT", figure, pad }, () =>
      this.#dealTurf(
        figure + 1,
        homes.filter((home) => home !== pad),
      ),
    );
  }

  /** Whoever comes first in one round comes last in the next one. */
  #arrangeOrder(): Figure[] {
    const first = (this.#starter + this.#round - 1) % this.#figures.length;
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
    this.#paidToll = 0;
    const turn: Turn = {
      figure,
      dice: undefined,
      picked: undefined,
      stepsLeft: 0,
    };
    this.#turn = turn;
    this.#show({ type: "TURN_STARTED", figure: figure.number }, () =>
      this.#prepare(turn),
    );
  }

  /** Before the dice are rolled, there may be an item to use, or glue. */
  #prepare(turn: Turn): void {
    const { figure } = turn;
    if (figure.isStuck) {
      figure.isStuck = false;
      this.#phase = "WALK";
      turn.stepsLeft = 1;
      turn.isWithoutDice = true;
      this.#show({ type: "GLUE_FELT", figure: figure.number }, () =>
        this.#walkOn(turn),
      );
      return;
    }
    const usable = [...figure.items].filter((item) =>
      this.#canUse(figure, item),
    );
    if (usable.length === 0) {
      this.#roll(turn);
      return;
    }
    this.#ask(
      figure,
      {
        kind: "ITEM",
        options: [...usable.map((item) => itemKinds.indexOf(item)), "PASS"],
        fallback: "PASS",
      },
      (choice) => {
        const item = choice === "PASS" ? undefined : itemKinds[choice];
        if (item) this.#useItem(turn, item);
        else this.#roll(turn);
      },
    );
  }

  #canUse(figure: Figure, item: ItemKind): boolean {
    switch (item) {
      case "THIRD_DIE":
        return true;
      case "PADLOCK":
        return this.#findTurfsToLock(figure).length > 0;
      case "HAND_CART":
        return this.#findRides(figure).length > 0;
      case "GLUE":
        return this.#findVictims(figure).length > 0;
      case "LONG_FINGERS":
        return this.#findPockets(figure).length > 0;
      case "SOAP":
        return this.#canSoap(figure);
      case "LOADED_DIE":
      case "BETTING_SLIP":
        return true;
      case "MOVING_VAN":
        return (
          this.#findTurfsToTrade(figure, true).length > 0 &&
          this.#findTurfsToTrade(figure, false).length > 0
        );
      // Does its work without being asked.
      case "CROWBAR":
        return false;
    }
  }

  /** Whoever does not know on what keeps the item, and rolls the dice. */
  #useItem(turn: Turn, item: ItemKind): void {
    const { figure } = turn;
    switch (item) {
      case "THIRD_DIE":
        figure.items.delete(item);
        this.#show({ type: "THIRD_DIE_USED", figure: figure.number }, () =>
          this.#roll(turn, true),
        );
        return;
      case "PADLOCK":
        return this.#askWhatFor(turn, item, this.#findTurfsToLock(figure));
      case "HAND_CART":
        return this.#askWhatFor(turn, item, this.#findRides(figure));
      case "GLUE":
        return this.#askWhatFor(turn, item, this.#findVictims(figure));
      case "LONG_FINGERS":
        return this.#askWhatFor(turn, item, this.#findPockets(figure));
      case "SOAP":
        figure.items.delete(item);
        return this.#laySoap(turn);
      case "LOADED_DIE":
        return this.#askWhatFor(turn, item, listDieFaces());
      case "BETTING_SLIP":
        return this.#askWhatFor(
          turn,
          item,
          this.#figures.map(({ number }) => number),
        );
      case "MOVING_VAN":
        return this.#askForTrade(turn);
      case "CROWBAR":
        throw new Error("Nobody can choose to use the crowbar");
    }
  }

  #askWhatFor(
    turn: Turn,
    kind:
      | "PADLOCK"
      | "HAND_CART"
      | "GLUE"
      | "LONG_FINGERS"
      | "LOADED_DIE"
      | "BETTING_SLIP",
    targets: readonly number[],
  ): void {
    const { figure } = turn;
    this.#ask(
      figure,
      { kind, options: [...targets, "PASS"], fallback: "PASS" },
      (target) => {
        if (target === "PASS") {
          this.#roll(turn);
          return;
        }
        figure.items.delete(kind);
        switch (kind) {
          case "PADLOCK":
            return this.#lock(turn, target);
          case "HAND_CART":
            return this.#ride(turn, target);
          case "GLUE":
            return this.#glue(turn, target);
          case "LONG_FINGERS":
            return this.#steal(turn, this.#find(target));
          case "LOADED_DIE":
            return this.#rollLoaded(turn, target);
          case "BETTING_SLIP":
            return this.#placeBet(turn, this.#find(target));
        }
      },
    );
  }

  /** Everybody who has something to lose. */
  #findPockets(figure: Figure): number[] {
    return this.#figures
      .filter((other) => other !== figure && other.cash > 0)
      .map(({ number }) => number);
  }

  #steal(turn: Turn, victim: Figure): void {
    const { figure } = turn;
    const pair = { figure: figure.number, other: victim.number };
    this.#show({ type: "LONG_FINGERS_USED", ...pair }, () => {
      const amount = transferCash(victim, figure, rules.loot);
      this.#show({ type: "CASH_STOLEN", ...pair, amount }, () =>
        this.#roll(turn),
      );
    });
  }

  /** Nobody ever walks to the start, and at the very end, nobody walks at all. */
  #canSoap({ pad }: Figure): boolean {
    return (
      !this.#soaps.has(pad) &&
      this.#padAt(pad).kind !== "START" &&
      (this.#round < this.#rounds || this.#upcoming.length > 0)
    );
  }

  #laySoap(turn: Turn): void {
    const { figure } = turn;
    const { number, pad } = figure;
    this.#soaps.set(pad, figure);
    this.#show({ type: "SOAP_LAID", figure: number, pad }, () =>
      this.#roll(turn),
    );
  }

  /** Shows what everybody expects, and nobody can choose anything else. */
  #rollLoaded(turn: Turn, die: number): void {
    const { number } = turn.figure;
    this.#show({ type: "LOADED_DIE_USED", figure: number }, () => {
      const dice: Dice = [die];
      turn.dice = dice;
      this.#show({ type: "ROLLED", figure: number, dice }, () =>
        this.#pickDie(turn, die),
      );
    });
  }

  #placeBet(turn: Turn, other: Figure): void {
    const { figure } = turn;
    figure.bet = other;
    const pair = { figure: figure.number, other: other.number };
    this.#show({ type: "BET_PLACED", ...pair }, () => this.#roll(turn));
  }

  /** @param winners Everybody on the first place of the minigame. */
  #settleBets(winners: readonly number[], proceed: () => void): void {
    const figure = this.#order.find(({ bet }) => bet);
    const bet = figure?.bet;
    if (!figure || !bet) return proceed();
    figure.bet = undefined;
    const goOn = () => this.#settleBets(winners, proceed);
    const pair = { figure: figure.number, other: bet.number };
    if (!winners.includes(bet.number)) {
      return this.#show({ type: "BET_LOST", ...pair }, goOn);
    }
    const amount = rules.betPrize;
    figure.cash += amount;
    this.#show({ type: "BET_WON", ...pair, amount }, goOn);
  }

  /**
   * What a moving van can carry. Of all others, only the next turfs on the way
   * are offered, and of the own ones those that it takes longest to get back to.
   */
  #findTurfsToTrade(figure: Figure, isOwn: boolean): number[] {
    const distances = this.#measureWays(figure.pad);
    const distanceTo = (pad: number) => distances.get(pad) ?? Infinity;
    const direction = isOwn ? -1 : 1;
    return Array.from(this.#turfs)
      .filter(
        ([, turf]) =>
          (turf.owner === figure) === isOwn &&
          !turf.isExtended &&
          !this.#isLocked(turf),
      )
      .map(([pad]) => pad)
      .sort((one, other) => direction * (distanceTo(one) - distanceTo(other)))
      .slice(0, rules.vanChoices);
  }

  #askForTrade(turn: Turn): void {
    const { figure } = turn;
    const askFor = (
      kind: "MOVING_VAN" | "VAN_LOAD",
      proceed: (pad: number) => void,
    ) => {
      const pads = this.#findTurfsToTrade(figure, kind === "VAN_LOAD");
      this.#ask(
        figure,
        { kind, options: [...pads, "PASS"], fallback: "PASS" },
        (pad) => (pad === "PASS" ? this.#roll(turn) : proceed(pad)),
      );
    };
    askFor("MOVING_VAN", (taken) =>
      askFor("VAN_LOAD", (given) => this.#trade(turn, taken, given)),
    );
  }

  #trade(turn: Turn, taken: number, given: number): void {
    const { figure } = turn;
    const [wanted, offered] = [taken, given].map((pad) => this.#turfs.get(pad));
    if (!wanted || !offered) throw new Error("Nobody owns one of the turfs");
    figure.items.delete("MOVING_VAN");
    const other = wanted.owner;
    wanted.owner = figure;
    offered.owner = other;
    const pair = { figure: figure.number, other: other.number };
    this.#show({ type: "TURFS_TRADED", ...pair, taken, given }, () =>
      this.#roll(turn),
    );
  }

  /** How many steps it is at least to every pad. */
  #measureWays(from: number): Map<number, number> {
    const distances = new Map([[from, 0]]);
    // Grows while it is walked through.
    for (const [pad, distance] of distances) {
      for (const { to } of this.#padAt(pad).next) {
        if (!distances.has(to)) distances.set(to, distance + 1);
      }
    }
    return distances;
  }

  #findTurfsToLock(figure: Figure): number[] {
    return Array.from(this.#turfs)
      .filter(([, turf]) => turf.owner === figure && !this.#isLocked(turf))
      .map(([pad]) => pad);
  }

  #lock(turn: Turn, pad: number): void {
    const until = this.#round + rules.padlockRounds - 1;
    const turf = this.#turfs.get(pad);
    if (turf) turf.lockedUntil = until;
    const { number } = turn.figure;
    this.#show({ type: "TURF_LOCKED", figure: number, pad, until }, () =>
      this.#roll(turn),
    );
  }

  /** All it may take or extend nearby, and at least one free turf. */
  #findRides(figure: Figure): number[] {
    const rides: number[] = [];
    const known = new Set([figure.pad]);
    let edge = [figure.pad];
    for (let distance = 1; edge.length > 0; distance++) {
      const next = edge.flatMap((pad) => this.#padAt(pad).next);
      edge = [...new Set(next.map(({ to }) => to))].filter(
        (pad) => !known.has(pad),
      );
      for (const pad of edge) {
        known.add(pad);
        if (this.#padAt(pad).kind !== "TURF") continue;
        const turf = this.#turfs.get(pad);
        const isInReach = distance <= rules.handCartReach;
        const canGetIt =
          turf?.owner === figure
            ? this.#canExtend(figure, turf)
            : !this.#isBarred(figure, turf) &&
              this.#priceFor(figure, turf) <= figure.cash;
        if (canGetIt && (isInReach || !turf)) rides.push(pad);
      }
      if (
        distance >= rules.handCartReach &&
        rides.some((pad) => !this.#turfs.has(pad))
      ) {
        break;
      }
    }
    return rides;
  }

  /** Nobody pays on the way, because the cart does not stop. */
  #ride(turn: Turn, to: number): void {
    const { figure } = turn;
    const from = figure.pad;
    figure.pad = to;
    turn.isWithoutDice = true;
    this.#phase = "WALK";
    this.#show({ type: "CART_RIDDEN", figure: figure.number, from, to }, () =>
      this.#arrive(figure),
    );
  }

  /** Glue is wasted on whoever has no turn left, and does not stick twice. */
  #findVictims(figure: Figure): number[] {
    return this.#figures
      .filter(
        (other) =>
          other !== figure &&
          !other.isStuck &&
          (this.#round < this.#rounds || this.#upcoming.includes(other)),
      )
      .map(({ number }) => number);
  }

  #glue(turn: Turn, other: number): void {
    this.#find(other).isStuck = true;
    const { number } = turn.figure;
    this.#show({ type: "GLUE_SPILLED", figure: number, other }, () =>
      this.#roll(turn),
    );
  }

  #roll(turn: Turn, hasThirdDie = false): void {
    const pair = [this.#rollDie(), this.#rollDie()] as const;
    const dice: Dice = hasThirdDie ? [...pair, this.#rollDie()] : pair;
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
    figure.tally.STEPS++;
    const proceed = () => {
      const soaper = this.#soaps.get(to);
      if (soaper) this.#slip(turn, soaper);
      else if (turn.stepsLeft === 0) this.#arrive(figure);
      else this.#passPad(figure, () => this.#walkOn(turn));
    };
    this.#show({ type: "STEPPED", figure: figure.number, from, to }, () => {
      if (!toll || toll.amount === 0) return proceed();
      // Nobody should lose cash without noticing it.
      this.#schedule.after(waitMsOf(toll, this.#tempo), proceed);
    });
    const toll = this.#collectToll(figure);
  }

  /** Whoever slips goes no further, even if it is their own soap. */
  #slip(turn: Turn, soaper: Figure): void {
    const { figure } = turn;
    const { number, pad } = figure;
    this.#soaps.delete(pad);
    turn.stepsLeft = 0;
    this.#show(
      { type: "SOAP_SLIPPED", figure: number, owner: soaper.number, pad },
      () => this.#arrive(figure),
    );
  }

  /** Nobody has to hear about it if there is nothing to buy on the way. */
  #passPad(figure: Figure, proceed: () => void): void {
    const { kind } = this.#padAt(figure.pad);
    if (kind === "KIOSK" && !this.#findKioskTrouble(figure)) {
      this.#offerItems(figure, proceed);
    } else if (kind === "TURF" && !this.#findTurfTrouble(figure)) {
      this.#offerTurf(figure, {
        isPassing: true,
        refuse: proceed,
        end: (event) => this.#show(event, proceed),
      });
    } else {
      proceed();
    }
  }

  /** @returns what everybody hears about it, if the turf is not their own. */
  #collectToll(
    figure: Figure,
  ): Extract<BoardEvent, { type: "TOLL_PAID" }> | undefined {
    this.#paidToll = 0;
    const turf = this.#turfs.get(figure.pad);
    if (!turf || turf.owner === figure) return undefined;
    const { owner } = turf;
    const toll = tollOf(this.#stateOf(turf));
    const amount = transferCash(figure, owner, toll);
    this.#paidToll = amount;
    figure.tally.TOLL_PAID += amount;
    const event = {
      type: "TOLL_PAID",
      figure: figure.number,
      owner: owner.number,
      pad: figure.pad,
      amount,
    } as const;
    this.#events.push(event);
    return event;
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
        return this.#stopAtTurf(figure);
      case "SWAP":
        return this.#offerSwap(figure);
      case "DUEL":
        return this.#offerDuel(figure);
      case "STEW":
        return this.#stopAtPot(figure);
      case "TRAP":
        return this.#springTrap(figure);
      case "KIOSK":
        return this.#stopAtKiosk(figure);
      case "START":
        // Nobody walks there. Whoever is swapped there simply starts again.
        return this.#startNextTurn();
    }
  }

  #stopAtKiosk(figure: Figure): void {
    const { number, pad } = figure;
    const reason = this.#findKioskTrouble(figure);
    if (reason) {
      this.#endTurn({ type: "KIOSK_USELESS", figure: number, pad, reason });
      return;
    }
    this.#offerItems(
      figure,
      () => this.#startNextTurn(),
      () => this.#endTurn({ type: "PASSED", figure: number, kind: "KIOSK" }),
    );
  }

  #findKioskTrouble(
    figure: Figure,
  ): "CLOSED" | "HANDS_FULL" | "BROKE" | undefined {
    if (this.#round === this.#rounds) return "CLOSED";
    if (figure.items.size >= rules.mostItems) return "HANDS_FULL";
    if (this.#listAffordableItems(figure).length === 0) return "BROKE";
    return undefined;
  }

  /** Without what the figure already carries. */
  #listAffordableItems({ cash, items }: Figure): ItemKind[] {
    return this.#stock.filter(
      (item) => rules.itemPrices[item] <= cash && !items.has(item),
    );
  }

  /** @param refuse What happens if the figure buys nothing. */
  #offerItems(figure: Figure, proceed: () => void, refuse = proceed): void {
    const stock = this.#listAffordableItems(figure);
    while (stock.length > rules.itemsOnOffer) {
      stock.splice(drawInteger(this.#random, 0, stock.length - 1), 1);
    }
    this.#ask(
      figure,
      {
        kind: "KIOSK",
        options: [...stock.map((item) => itemKinds.indexOf(item)), "PASS"],
        fallback: "PASS",
      },
      (choice) => {
        const item = choice === "PASS" ? undefined : itemKinds[choice];
        if (!item) {
          refuse();
          return;
        }
        const price = rules.itemPrices[item];
        figure.cash -= price;
        figure.tally.KIOSK_CASH += price;
        figure.items.add(item);
        const { number, pad } = figure;
        this.#show(
          { type: "ITEM_BOUGHT", figure: number, pad, item, price },
          proceed,
        );
      },
    );
  }

  #findCash(figure: Figure): void {
    const amount = rules.cashPadGain;
    figure.cash += amount;
    const { number, pad } = figure;
    this.#endTurn({ type: "CASH_FOUND", figure: number, pad, amount });
  }

  #stopAtTurf(figure: Figure): void {
    const trouble = this.#findTurfTrouble(figure);
    if (trouble) {
      this.#endTurn(trouble);
      return;
    }
    const { number, pad } = figure;
    const isOwn = this.#turfs.get(pad)?.owner === figure;
    this.#offerTurf(figure, {
      isPassing: false,
      refuse: () =>
        this.#endTurn(
          isOwn
            ? { type: "OWN_TURF_VISITED", figure: number, pad }
            : { type: "PASSED", figure: number, kind: "TURF" },
        ),
      end: (event) => this.#endTurn(event),
    });
  }

  /** Why the figure can neither buy nor extend the turf it stands on. */
  #findTurfTrouble(figure: Figure): BoardEvent | undefined {
    const { number, pad, cash } = figure;
    const turf = this.#turfs.get(pad);
    if (turf?.owner === figure) {
      return this.#canExtend(figure, turf)
        ? undefined
        : { type: "OWN_TURF_VISITED", figure: number, pad };
    }
    if (turf && this.#isBarred(figure, turf)) {
      const { owner, lockedUntil: until } = turf;
      return {
        type: "TURF_BARRED",
        figure: number,
        owner: owner.number,
        pad,
        until,
      };
    }
    const price = this.#priceFor(figure, turf) - this.#paidToll;
    return cash < price
      ? { type: "TURF_TOO_EXPENSIVE", figure: number, pad, price }
      : undefined;
  }

  /** Only for whoever has no trouble with it. */
  #offerTurf(figure: Figure, offer: Offer): void {
    const { pad } = figure;
    const turf = this.#turfs.get(pad);
    if (turf?.owner === figure) {
      this.#ask(
        figure,
        {
          kind: "EXTEND",
          options: [pad, "PASS"],
          fallback: "PASS",
          price: rules.extensionPrice,
        },
        (choice) => {
          if (choice === "PASS") offer.refuse();
          else this.#extendTurf(pad, offer);
        },
      );
      return;
    }
    const credit = this.#paidToll;
    const price = this.#priceFor(figure, turf) - credit;
    const canExtend =
      !turf?.isExtended && figure.cash >= price + rules.extensionPrice;
    this.#ask(
      figure,
      {
        kind: "TURF",
        options: [pad, ...(canExtend ? ["WITH_TOWER" as const] : []), "PASS"],
        fallback: "PASS",
        price,
        ...(credit > 0 && { credit }),
      },
      (choice) => {
        if (choice === "PASS") offer.refuse();
        else if (choice !== "WITH_TOWER") {
          this.#takeTurf(figure, pad, price, offer);
        } else {
          const extend = () => this.#extendTurf(pad, offer);
          this.#takeTurf(figure, pad, price, {
            ...offer,
            end: (event) => this.#show(event, extend),
          });
        }
      },
    );
  }

  #extendTurf(pad: number, { isPassing, end }: Offer): void {
    const turf = this.#turfs.get(pad);
    if (!turf) throw new Error(`Nobody owns pad ${pad}`);
    const price = rules.extensionPrice;
    turf.owner.cash -= price;
    turf.paid += price;
    turf.isExtended = true;
    end({
      type: "TURF_EXTENDED",
      figure: turf.owner.number,
      pad,
      price,
      ...(isPassing && { isPassing }),
    });
  }

  /** What a turf costs this figure, whether somebody else owns it or not. */
  #priceFor(figure: Figure, turf: Turf | undefined): number {
    if (!turf) return rules.turfPrice;
    const hasCrowbar = figure.items.has("CROWBAR");
    return turf.paid + (hasCrowbar ? 0 : rules.takeoverSurcharge);
  }

  #canExtend({ cash }: Figure, { isExtended }: Turf): boolean {
    return !isExtended && cash >= rules.extensionPrice;
  }

  /** What everybody may know about it, besides owner and price. */
  #stateOf(turf: Turf) {
    return {
      ...(turf.isExtended && { isExtended: true as const }),
      ...(this.#isLocked(turf) && { lockedUntil: turf.lockedUntil }),
    };
  }

  #isLocked({ lockedUntil }: Turf): boolean {
    return lockedUntil >= this.#round;
  }

  #isBarred(figure: Figure, turf: Turf | undefined): boolean {
    if (!turf || figure.items.has("CROWBAR")) return false;
    return this.#isLocked(turf);
  }

  /** @param price Without the toll that the figure has already paid. */
  #takeTurf(
    figure: Figure,
    pad: number,
    price: number,
    { isPassing, end }: Offer,
  ): void {
    const { number } = figure;
    const turf = this.#turfs.get(pad);
    const isExtended = turf?.isExtended ?? false;
    const paid = price + this.#paidToll;
    const take = () => {
      figure.cash -= price;
      this.#turfs.set(pad, {
        owner: figure,
        paid,
        isExtended,
        lockedUntil: 0,
      });
    };
    if (!turf) {
      take();
      end({
        type: "TURF_CLAIMED",
        figure: number,
        pad,
        price,
        ...(isPassing && { isPassing }),
      });
      return;
    }
    const takeOver = () => {
      take();
      end({
        type: "TURF_TAKEN_OVER",
        figure: number,
        pad,
        price,
        previousOwner: turf.owner.number,
        ...(isPassing && { isPassing }),
        ...(isExtended && { isExtended }),
      });
    };
    if (!figure.items.delete("CROWBAR")) {
      takeOver();
      return;
    }
    this.#show(
      {
        type: "CROWBAR_USED",
        figure: number,
        pad,
        saved: rules.takeoverSurcharge,
        hasBrokenLock: this.#isLocked(turf),
      },
      takeOver,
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
    challenger.tally.DUELS++;
    opponent.tally.DUELS++;
    this.#events.push({ type: "DUEL_STARTED", ...pair });
    this.#game = {
      request: { kind: "DUEL", figures: [pair.challenger, pair.opponent] },
      end: (ranking) => {
        const placements = placementsIn(ranking, false);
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

  get #isStewEaten(): boolean {
    return this.#stewRound === this.#round;
  }

  /** Once per round is enough, because everybody has to play along. */
  #stopAtPot(figure: Figure): void {
    const { number, pad } = figure;
    if (this.#isStewEaten) {
      const amount = rules.stewLeftovers;
      figure.cash += amount;
      this.#endTurn({ type: "STEW_LEFTOVERS", figure: number, pad, amount });
      return;
    }
    this.#stewRound = this.#round;
    this.#show({ type: "STEW_STARTED", figure: number }, () =>
      this.#playTogether("STEW", { leader: number }, () =>
        this.#startNextTurn(),
      ),
    );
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
    figure.tally.TRAPS++;
    this.#endTurn({ type: "TRAPPED", figure: figure.number, from, to });
  }

  #startMinigame(): void {
    this.#phase = "MINIGAME";
    this.#turn = undefined;
    this.#events.push({ type: "MINIGAME_STARTED" });
    this.#playTogether("MINIGAME", {}, () => {
      if (this.#round < this.#rounds) this.#startRound();
      else this.#startShow();
    });
  }

  /** Goes on once everybody is paid, however long the game takes. */
  #playTogether(
    kind: "MINIGAME" | "STEW",
    options: Pick<GameRequest, "leader">,
    proceed: () => void,
  ): void {
    this.#game = {
      request: {
        kind,
        figures: this.#figures.map(({ number }) => number),
        ...options,
      },
      end: (ranking, hasTeams) => {
        const prizes = findPrizes(kind, ranking, hasTeams);
        const events: BoardEvent[] = [];
        for (const [number, placement] of placementsIn(ranking, hasTeams)) {
          const amount = prizes.get(number) ?? 0;
          const figure = this.#find(number);
          figure.cash += amount;
          if (placement === 1) figure.tally.MINIGAMES_WON++;
          events.push({
            type: "PAID_OUT",
            figure: number,
            placement,
            amount,
          });
        }
        this.#events.push(...events);
        // All of them are paid at the same moment.
        const waits = events.map((event) => waitMsOf(event, this.#tempo));
        this.#schedule.after(Math.max(...waits), () => {
          // Nobody bets on a team.
          if (kind === "STEW") return proceed();
          const winners = events.flatMap((event) =>
            event.type === "PAID_OUT" && event.placement === 1
              ? event.figure
              : [],
          );
          this.#settleBets(winners, proceed);
        });
      },
    };
  }

  /** The step of the show that is to be seen, if it is running. */
  get showStep(): ShowEvent | undefined {
    return this.#scene?.event;
  }

  /**
   * Whether anybody can have asked for the next step. Right after it has begun,
   * they still meant the one before.
   */
  get isShowSettled(): boolean {
    const { startedAt = Infinity } = this.#scene ?? {};
    return this.#schedule.now - startedAt >= rules.leastShowMs / 2;
  }

  /** Everybody has seen enough of this step, so it only lasts until then. */
  shortenShow(): void {
    const scene = this.#scene;
    if (!scene) return;
    const left = Math.max(
      0,
      scene.startedAt + rules.leastShowMs - this.#schedule.now,
    );
    if (scene.end.at <= this.#schedule.now + left) return;
    this.#schedule.cancel(scene.end);
    scene.end = this.#schedule.after(left, () => this.#goOnWithShow());
  }

  /** Nobody watches any more, so it is over at once, with the same outcome. */
  skipShow(): void {
    while (this.#scene) {
      this.#schedule.cancel(this.#scene.end);
      this.#goOnWithShow();
    }
  }

  #startShow(): void {
    this.#phase = "AWARDS";
    const open = this.#listAwards();
    const drawn: AwardView[] = [];
    while (open.length > 0 && drawn.length < rules.awardCount) {
      const award = drawFrom(this.#random, open);
      open.splice(open.indexOf(award), 1);
      drawn.push(award);
    }
    this.#upcomingSteps = planShow({
      awards: drawn,
      tallies: this.#figures.map(({ tally }) => tally),
      placements: this.#findPlacements(drawn),
    });
    this.#goOnWithShow();
  }

  #goOnWithShow(): void {
    this.#scene = undefined;
    const event = this.#upcomingSteps.shift();
    if (!event) {
      this.#finish();
      return;
    }
    if (event.type === "AWARD_GIVEN") {
      const { award, figures, count } = event;
      this.#awards.push({ award, figures, count });
    }
    if (event.type === "PLACE_REVEALED") {
      const { placement, figures } = event;
      this.#revealed = [...this.#revealed, { placement, figures }];
    }
    if (event.type === "WINNER_REVEALED") this.#revealBest();
    this.#events.push(event);
    const lengthMs = waitMsOf(event, this.#tempo);
    this.#scene = {
      event,
      startedAt: this.#schedule.now,
      lengthMs,
      end: this.#schedule.after(lengthMs, () => this.#goOnWithShow()),
    };
  }

  /** With the winner, everybody also knows who has only almost won. */
  #revealBest(): void {
    const known = new Set(this.#revealed.flatMap(({ figures }) => figures));
    const others = groupByPlacement(this.#findPlacements(this.#awards))
      .filter(({ figures }) => !figures.some((figure) => known.has(figure)))
      .reverse();
    this.#revealed = [...this.#revealed, ...others];
  }

  #describeShow({ event, startedAt, lengthMs }: Scene): ShowView {
    return {
      step: event,
      elapsedMs: this.#schedule.now - startedAt,
      lengthMs,
      ...findCounts(event, this.#figures),
      revealed: [...this.#revealed],
      // The board does not know who is a person, see `Match`.
      unready: [],
    };
  }

  /** Nobody deserves anything for what everybody did just as often, or for once. */
  #listAwards(): AwardView[] {
    return (
      awardKinds
        .map((award) => {
          const counts = this.#figures.map(({ tally }) => tally[award]);
          const count = Math.max(...counts);
          const figures = [...counts.keys()].filter(
            (figure) => counts[figure] === count,
          );
          return { award, figures, count };
        })
        // One against zero is not a race, and often several would win at once.
        .filter(
          ({ figures, count }) =>
            count >= 2 && figures.length < this.#figures.length,
        )
    );
  }

  #finish(): void {
    this.#phase = "FINISHED";
    const placements = this.#findPlacements(this.#awards);
    this.#placements = placements;
    this.#events.push({ type: "FINISHED", placements });
  }

  #findPlacements(awards: readonly AwardView[]): number[] {
    const turfs = Array.from(this.#turfs.values(), (turf) => ({
      isExtended: turf.isExtended,
      owner: turf.owner.number,
    }));
    const scores = this.#figures.map((figure) => {
      const ownCount = countTurfs(turfs, figure.number);
      const { length: awardCount } = awards.filter(({ figures }) =>
        figures.includes(figure.number),
      );
      return { figure, ownCount, turfCount: ownCount + awardCount };
    });
    return scores.map(
      (own) =>
        1 +
        scores.filter(
          (other) =>
            (other.turfCount - own.turfCount ||
              // Awards are luck to some extent, turfs had to be paid.
              other.ownCount - own.ownCount ||
              other.figure.cash - own.figure.cash) > 0,
        ).length,
    );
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
    const { kind } = decision;
    const close = (option: Option) => {
      this.#schedule.cancel(timeout);
      this.#open = undefined;
      // `PICKED` says the same about the dice.
      if (kind === "DIE") return proceed(option);
      this.#mention(
        { type: "DECIDED", figure: figure.number, kind, choice: option },
        () => proceed(option),
      );
    };
    const { firstDecisionLimitMs, decisionLimitMs } = tempos[this.#tempo];
    const limitMs = this.#round === 1 ? firstDecisionLimitMs : decisionLimitMs;
    const timeout = this.#schedule.after(limitMs, () =>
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

function listDieFaces(): number[] {
  return Array.from({ length: rules.dieFaces }, (_, index) => index + 1);
}

/** Nobody can pay more than they have. Returns what was really paid. */
function transferCash(from: Figure, to: Figure, amount: number): number {
  const paid = Math.min(amount, from.cash);
  from.cash -= paid;
  to.cash += paid;
  return paid;
}

/** Until the award is handed out, everybody sees who did how much. */
function findCounts(
  event: ShowEvent,
  figures: readonly Figure[],
): Pick<ShowView, "counts"> {
  const isKnown =
    event.type === "AWARD_COUNTED" || event.type === "AWARD_GIVEN";
  return isKnown
    ? { counts: figures.map(({ tally }) => tally[event.award]) }
    : {};
}
