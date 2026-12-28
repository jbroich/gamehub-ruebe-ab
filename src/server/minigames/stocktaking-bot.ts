import {
  findBay,
  findBayCenter,
  findBayOf,
  findHalfDepth,
  findSchedule,
  type Shelf,
  type StockRound,
  stocktaking,
  type StocktakingDetails,
} from "../../shared/minigames/stocktaking.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
} from "../../shared/movement.ts";
import { drawFrom, drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import { findShoveAtNearest } from "./bot-shove.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How likely it still knows every single thing if there were seven. */
  memory: number;
  /** So long it compares at least and at most until it runs. */
  fastest: number;
  slowest: number;
  /** How likely it uses a chance to shove, in every step. */
  aggression: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { memory: 0.3, fastest: 26, slowest: 62, aggression: 0.01 },
  AVERAGE: { memory: 0.45, fastest: 20, slowest: 54, aggression: 0.015 },
  STRONG: { memory: 0.65, fastest: 15, slowest: 46, aggression: 0.02 },
};

/** Whoever has no idea looks for so long at what the others do. */
const hesitation = 50;
/** Around the middle of a bay, everybody has a favorite place. */
const spread = 0.7;
const tolerance = 0.25;

/** Remembers a shelf like a human, and runs with nothing but the keys. */
export function createStocktakingBot(
  rules: { readonly details: StocktakingDetails },
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  /** The shelf as it was before the shutter came down, if it was there. */
  let memory: { readonly round: number; readonly shelf: Shelf } | undefined;
  /** What it makes of the difference. Without a bay, it has no idea. */
  let idea:
    | { readonly round: number; bay?: number; readonly runsAt: number }
    | undefined;
  /** From the middle, no bay is far. */
  let goal = drawGoal(0);

  function drawGoal(x: number): { x: number; z: number } {
    const draw = (reach: number) => (2 * random() - 1) * reach;
    const depth = findHalfDepth(rules.details.places.length) - bodyRadius;
    return { x: x + draw(spread), z: draw(depth) };
  }

  function compare(round: StockRound, after: Shelf): void {
    const place = after.findIndex((good, i) => good !== memory?.shelf[i]);
    // The fuller the shelf, the less of it anybody remembers.
    const chance = weakness.memory ** (after.filter(Boolean).length / 7);
    const isKnown = memory?.round === round.number && random() < chance;
    const { fastest, slowest } = weakness;
    const time = isKnown ? drawInteger(random, fastest, slowest) : hesitation;
    idea = {
      round: round.number,
      runsAt: findSchedule(round).reopensAt + time,
      ...(isKnown && { bay: findBayOf(place) }),
    };
  }

  /** Runs after somebody else, or anywhere. */
  function guessBay(pawns: readonly Pawn[]): number {
    const others = pawns.filter((_, index) => index !== position);
    return random() < 0.7 && others.length > 0
      ? findBay(drawFrom(random, others))
      : drawInteger(random, 0, stocktaking.bayCount - 1);
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me) return idle;
    const { round, before, after } = rules.details;
    const { reopensAt, endsAt } = findSchedule(round);
    if (step < reopensAt) {
      if (before && memory?.round !== round.number) {
        memory = { round: round.number, shelf: before };
        goal = drawGoal(0);
      }
    } else if (after && step <= endsAt) {
      if (idea?.round !== round.number) compare(round, after);
      if (idea && step === Math.min(endsAt, idea.runsAt)) {
        goal = drawGoal(findBayCenter(idea.bay ?? guessBay(pawns)));
      }
    }
    const push = findShoveAtNearest(position, pawns);
    if (push && random() < weakness.aggression) return push;
    return walkTo(me, goal);
  };
}

function walkTo(me: Pawn, goal: { x: number; z: number }): Input {
  const steer = (missing: number) =>
    Math.abs(missing) < tolerance ? 0 : Math.sign(missing);
  return { ...idle, x: steer(goal.x - me.x), z: steer(goal.z - me.z) };
}
