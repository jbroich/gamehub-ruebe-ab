// Schälmaschine: everybody has a hand in a peeling machine, and its roller comes
// down on them. The longer somebody waits, the more they get, and whoever comes
// out last gets it twice. Whoever is still in there when the roller arrives gets
// nothing, except for a peeling.
//
// How a slow connection stays fair
//
// The roller is shown in the step that a page has seen of the others, and every
// input says which one that was when the key went down, with fractions. So what
// counts is where the roller was on the own screen. A round is only decided once
// everybody has seen the roller arrive.
//
// What a page can learn: every movement of the roller is only sent when it
// begins, and never how long it will go on. A feint and the real thing begin in
// exactly the same way.

import {
  createPawn,
  stepsPerSecond,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawInteger, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { Sight } from "./sight.ts";

/** Every number of the rules. Distances are shares of the way, times steps. */
export const peeler = {
  roundCount: 5,
  /** Until all hands are in the machine and it starts. */
  loading: 1.1 * stepsPerSecond,
  /** To see who got what, and what is left of the others. */
  reveal: 1.7 * stepsPerSecond,
  /** The roller strikes at some moment between these two. */
  strike: { least: 1.5 * stepsPerSecond, most: 6.2 * stepsPerSecond },
  /** As fast it comes down when it strikes, and also for a feint. */
  strikeSpeed: 1 / 14,
  feint: { least: 3, most: 5 },
  creepSpeed: { least: 0.003, most: 0.008 },
  creep: { least: 8, most: 26 },
  hold: { least: 7, most: 22 },
  /** Closer than this, it only creeps up again or strikes. */
  closest: 0.5,
  /** What a second is worth, and that it is worth more every second. */
  worth: { perSecond: 3, perSquare: 1.5 },
  /** For whoever comes out last, and still in time. */
  lastFactor: 2,
  /** Between two figures, in meters. */
  distance: 1.55,
} as const;

/** What the roller does from this step on, until the next entry. */
export interface RollerMove {
  step: number;
  /** From 1, all the way up, to 0, where the hands are. */
  height: number;
  /** Per step. Below 0, it comes down. */
  speed: number;
}

export interface PeelerResult {
  /** What everybody got in this round, twice already for the last one. */
  gains: readonly number[];
  /** Who was too late. */
  peeled: readonly number[];
  /** Who came out last and still in time. */
  bravest: readonly number[];
}

export interface PeelerRound {
  /** When everybody puts their hand in. */
  from: number;
  /** When the results are known. Missing until then. */
  endsAt?: number;
}

export interface PeelerDetails {
  figureCount: number;
  /** All rounds so far, never the next one. */
  rounds: readonly PeelerRound[];
  /** Only of the latest round, and never anything that is still to come. */
  moves: readonly RollerMove[];
  /** Of all rounds that are over, in the same order. */
  results: readonly PeelerResult[];
}

export function createPeelerPawns(figureCount: number): Pawn[] {
  return Array.from({ length: figureCount }, (_, position) =>
    createPawn((position - (figureCount - 1) / 2) * peeler.distance, 0),
  );
}

/** The round that this step belongs to. */
export function findPeelerRound(
  rounds: readonly PeelerRound[],
  step: number,
): PeelerRound | undefined {
  return rounds.findLast(({ from }) => from < step);
}

/** How high the roller is in this step. */
export function findRoller(moves: readonly RollerMove[], step: number): number {
  const move = moves.findLast((one) => one.step <= step);
  if (!move) return 1;
  const height = move.height + move.speed * (step - move.step);
  return Math.min(1, Math.max(0, height));
}

/** When it arrived at the hands. Infinity as long as it has not. */
export function findImpact(moves: readonly RollerMove[], step: number): number {
  const move = moves.findLast((one) => one.step <= step);
  if (!move || move.speed >= 0) return Infinity;
  const impact = move.step - move.height / move.speed;
  return impact <= step ? impact : Infinity;
}

/** What a hand has earned that was in there until this step of the round. */
export function findWorth(round: PeelerRound, step: number): number {
  const { loading, worth } = peeler;
  const seconds = Math.max(0, step - round.from - loading) / stepsPerSecond;
  return Math.round(
    worth.perSecond * seconds + worth.perSquare * seconds * seconds,
  );
}

// A pawn never moves in this game. Its counter says since when it has its hand
// back, so pages can run ahead of the server as in every other game.

/** 0 as long as the hand is in the machine. */
export function stepsOutside({ freeSteps = 0 }: Pawn): number {
  return freeSteps;
}

export function createPeelerMove(
  readRounds: () => readonly PeelerRound[],
): MovePawns {
  return (pawns, inputs, step) => {
    const round = findPeelerRound(readRounds(), step);
    if (!round) return [...pawns];
    // Everybody puts it back in.
    const isNew = step === round.from + 1;
    return pawns.map((pawn, position) => {
      const outside = isNew ? 0 : stepsOutside(pawn);
      const input = inputs[position];
      const isPulling = input !== undefined && (input.jump || input.shove);
      const isLeaving = isPulling && isRunning(round, step);
      return {
        ...pawn,
        freeSteps: outside > 0 ? outside + 1 : isLeaving ? 1 : 0,
      };
    });
  };
}

function isRunning(round: PeelerRound, step: number): boolean {
  return step > round.from + peeler.loading && round.endsAt === undefined;
}

export function sumGains(
  results: readonly PeelerResult[],
  figureCount: number,
): number[] {
  return Array.from({ length: figureCount }, (_, position) =>
    results.reduce((sum, { gains }) => sum + (gains[position] ?? 0), 0),
  );
}

export function createPeelerRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: PeelerDetails } {
  let rounds: readonly PeelerRound[] = [{ from: 0 }];
  let results: readonly PeelerResult[] = [];
  let roller = new Roller(random, 0);
  /** What everybody had on their screen when they pulled, in this round. */
  let exits = new Map<number, number>();
  let isOver = false;
  const sight = new Sight(figureCount);
  const move = createPeelerMove(() => rounds);

  function finish(round: PeelerRound, impact: number, step: number): void {
    const everybody = Array.from({ length: figureCount }, (_, at) => at);
    const isSafe = (position: number) =>
      (exits.get(position) ?? Infinity) < impact;
    const latest = Math.max(
      ...everybody.filter(isSafe).map((position) => exits.get(position) ?? 0),
    );
    const bravest = everybody.filter(
      (position) => isSafe(position) && exits.get(position) === latest,
    );
    const gains = everybody.map((position) => {
      if (!isSafe(position)) return 0;
      const worth = findWorth(round, exits.get(position) ?? 0);
      return worth * (bravest.includes(position) ? peeler.lastFactor : 1);
    });
    const peeled = everybody.filter((position) => !isSafe(position));
    results = [...results, { gains, peeled, bravest }];
    rounds = [...rounds.slice(0, -1), { ...round, endsAt: step }];
  }

  return {
    pawns: createPeelerPawns(figureCount),
    get details() {
      return { figureCount, rounds, moves: roller.moves, results };
    },
    step(pawns, inputs, step) {
      const moved = move(pawns, inputs, step);
      const round = rounds.at(-1);
      sight.update(inputs, step);
      if (!round || isOver) return moved;
      if (round.endsAt !== undefined) {
        if (step < round.endsAt + peeler.reveal) return moved;
        if (rounds.length === peeler.roundCount) isOver = true;
        else {
          rounds = [...rounds, { from: step }];
          roller = new Roller(random, step);
          exits = new Map();
        }
        return moved;
      }
      moved.forEach((pawn, position) => {
        if (stepsOutside(pawn) !== 1 || exits.has(position)) return;
        exits.set(position, sight.of(position));
      });
      const areAllOut = exits.size === figureCount;
      // Nobody has to wait for a roller that can no longer hit anybody.
      roller.advance(step, areAllOut);
      const impact = findImpact(roller.moves, step);
      if (sight.latest >= impact) finish(round, impact, step);
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const gains = sumGains(results, figureCount);
      return [...new Set(gains)]
        .toSorted((one, other) => other - one)
        .map((gain) =>
          [...gains.keys()].filter((position) => gains[position] === gain),
        );
    },
  };
}

/** Longer than any page is behind. */
const rememberedMoves = 6;

type RollerMood = "HOLD" | "CREEP" | "FEINT" | "RECOVER" | "STRIKE";

/** Creeps, stops, twitches and strikes. Only the server knows what comes next. */
class Roller {
  moves: readonly RollerMove[];
  readonly #random: Random;
  readonly #startsAt: number;
  readonly #strikesAt: number;
  #mood: RollerMood = "HOLD";
  #changesAt: number;

  constructor(random: Random, from: number) {
    this.#random = random;
    this.#startsAt = from + peeler.loading;
    this.#strikesAt = this.#startsAt + this.#draw(peeler.strike);
    this.#changesAt = this.#startsAt;
    this.moves = [{ step: from, height: 1, speed: 0 }];
  }

  advance(step: number, isUseless: boolean): void {
    if (this.#mood === "STRIKE" || step <= this.#startsAt) return;
    if (step >= this.#strikesAt || isUseless) return this.#strike(step);
    if (step < this.#changesAt) return;
    this.#mood = this.#chooseMood(findRoller(this.moves, step));
    const { creep, hold, feint, creepSpeed, strikeSpeed } = peeler;
    switch (this.#mood) {
      case "CREEP": {
        const { least, most } = creepSpeed;
        const speed = least + this.#random() * (most - least);
        return this.#begin(step, -speed, this.#draw(creep));
      }
      case "FEINT":
        return this.#begin(step, -strikeSpeed, this.#draw(feint));
      case "RECOVER":
        return this.#begin(step, strikeSpeed / 3, this.#draw(hold));
      default:
        return this.#begin(step, 0, this.#draw(hold));
    }
  }

  #chooseMood(height: number): RollerMood {
    const { closest, feint, strikeSpeed } = peeler;
    if (height <= closest) return "RECOVER";
    // Whoever has just been frightened needs a moment to feel ashamed.
    if (this.#mood === "FEINT") return "RECOVER";
    const canFeint = height - feint.most * strikeSpeed > 0.34;
    const lot = this.#random();
    if (canFeint && lot < 0.28) return "FEINT";
    if (this.#mood !== "HOLD" && lot < 0.6) return "HOLD";
    return "CREEP";
  }

  #strike(step: number): void {
    this.#mood = "STRIKE";
    this.#begin(step, -peeler.strikeSpeed, Infinity);
  }

  #begin(step: number, speed: number, length: number): void {
    const height = Math.round(findRoller(this.moves, step) * 1000) / 1000;
    this.#changesAt = step + length;
    const move: RollerMove = { step, height, speed };
    this.moves = [...this.moves, move].slice(-rememberedMoves);
  }

  #draw({ least, most }: { least: number; most: number }): number {
    return drawInteger(this.#random, Math.round(least), Math.round(most));
  }
}
