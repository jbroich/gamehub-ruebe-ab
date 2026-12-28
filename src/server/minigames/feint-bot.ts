import {
  beats,
  type FeintDetails,
  type FeintMove,
  feintMoves,
  type FeintPrivateDetails,
  readStandings,
  type Strengths,
} from "../../shared/minigames/feint.ts";
import { idle, stepsPerSecond, type Input } from "../../shared/movement.ts";
import { drawInteger, type Random } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";
import type { Observation } from "./observation.ts";

/** How often a bot does what, from 0 to 1. All three together are 1. */
type Habits = Readonly<Record<FeintMove, number>>;

/** How somebody makes up their mind. What is missing to 1 goes to `greed`. */
interface Cunning {
  /** Beats what looks strongest at the other one, because that one may be greedy. */
  readonly trap: number;
  /** Mixes the moves so that nobody can take advantage of it. */
  readonly bluff: number;
}

/** Whoever has none of it does what looks strongest, as everybody expects. */
const cunning: Record<BotStrength, Cunning> = {
  WEAK: { trap: 0, bluff: 0.1 },
  AVERAGE: { trap: 0.12, bluff: 0.74 },
  STRONG: { trap: 0.18, bluff: 0.82 },
};

/** Nobody decides at once, and nobody waits until the last moment. */
const shortestThought = 0.4 * stepsPerSecond;
const longestThought = 1.1 * stepsPerSecond;
/** Enough that the habits hardly change anymore. */
const rehearsals = 300;

const keys: Readonly<Record<FeintMove, Input>> = {
  STRIKE: { ...idle, x: -1 },
  BLOCK: { ...idle, z: 1 },
  FEINT: { ...idle, x: 1 },
};

/**
 * Decides with nothing but what both can see: how strong every move of both is.
 * It never knows what the other one has chosen, only that they have.
 */
export function createFeintBot(
  observe: () => Observation<FeintDetails, FeintPrivateDetails>,
  { position, strength, random }: BotOptions,
): Autopilot {
  /** Of the exchange it thinks about. */
  let opensAt = -1;
  let decidesAt = 0;
  let move: FeintMove = "STRIKE";

  function think(details: FeintDetails): void {
    opensAt = details.opensAt;
    // Drawn before the move, so that the time it takes gives nothing away.
    decidesAt = opensAt + drawInteger(random, shortestThought, longestThought);
    const [first, second] = readStandings(details.log);
    const [me, rival] = position === 0 ? [first, second] : [second, first];
    move = chooseMove(me.strengths, rival.strengths);
  }

  function chooseMove(own: Strengths, rival: Strengths): FeintMove {
    const { trap, bluff } = cunning[strength];
    const mood = random();
    if (mood < trap) {
      const threat = findStrongest(rival, random);
      return (
        feintMoves.find((one) => one !== threat && beats(one, threat)) ?? threat
      );
    }
    if (mood < trap + bluff) return drawMove(rehearse(own, rival), random);
    return findStrongest(own, random);
  }

  return (_, step) => {
    const { details, privateDetails } = observe();
    if (details.opensAt !== opensAt) think(details);
    const isDue = step >= decidesAt && !privateDetails.choice;
    return isDue ? keys[move] : idle;
  };
}

/**
 * Lets both play against each other in the head, again and again. Everybody
 * always answers what the other one did so far. How often they did what in the
 * end is a mix that nobody can take advantage of.
 */
export function rehearse(own: Strengths, rival: Strengths): Habits {
  const worthOf = (move: FeintMove, other: FeintMove) =>
    (beats(move, other) ? own[move] : 0) -
    (beats(other, move) ? rival[other] : 0);
  const counts = { STRIKE: 1, BLOCK: 1, FEINT: 1 };
  const rivalCounts = { STRIKE: 1, BLOCK: 1, FEINT: 1 };
  const findBest = (rate: (move: FeintMove) => number) =>
    feintMoves.toSorted((one, other) => rate(other) - rate(one))[0] ?? "STRIKE";
  const sum = (rate: (move: FeintMove) => number) =>
    feintMoves.reduce((total, move) => total + rate(move), 0);
  for (let round = 0; round < rehearsals; round++) {
    const answer = findBest((move) =>
      sum((other) => rivalCounts[other] * worthOf(move, other)),
    );
    const rivalAnswer = findBest((other) =>
      sum((move) => -counts[move] * worthOf(move, other)),
    );
    counts[answer]++;
    rivalCounts[rivalAnswer]++;
  }
  const total = sum((move) => counts[move]);
  return {
    STRIKE: counts.STRIKE / total,
    BLOCK: counts.BLOCK / total,
    FEINT: counts.FEINT / total,
  };
}

function drawMove(habits: Habits, random: Random): FeintMove {
  let left = random();
  for (const move of feintMoves) {
    left -= habits[move];
    if (left < 0) return move;
  }
  return "FEINT";
}

function findStrongest(strengths: Strengths, random: Random): FeintMove {
  const most = Math.max(...Object.values(strengths));
  const strongest = feintMoves.filter((move) => strengths[move] === most);
  return strongest[drawInteger(random, 0, strongest.length - 1)] ?? "STRIKE";
}
