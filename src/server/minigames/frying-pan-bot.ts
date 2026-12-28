import { findDistance } from "../../shared/minigames/circle.ts";
import {
  findWave,
  isGlowing,
  type Pan,
  type Spot,
} from "../../shared/minigames/frying-pan.ts";
import {
  hasFallen,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
  walkSpeed,
} from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import { findShoveAtNearest } from "./bot-shove.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** So many steps after the spots have shown up, it notices them, roughly. */
  readonly reaction: number;
  /** So many steps pass until it looks around again. */
  readonly attention: number;
  /** How likely it shoves in every step in which that could free a place. */
  readonly aggression: number;
  /** So exactly it stands where it wants to, in meters. */
  readonly tolerance: number;
  /** How likely it jumps at the right moment if there is no place left. */
  readonly agility: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 19,
    attention: 22,
    aggression: 0.01,
    tolerance: 0.37,
    agility: 0.15,
  },
  AVERAGE: {
    reaction: 13,
    attention: 15,
    aggression: 0.02,
    tolerance: 0.28,
    agility: 0.35,
  },
  STRONG: {
    reaction: 10,
    attention: 11,
    aggression: 0.03,
    tolerance: 0.23,
    agility: 0.5,
  },
};

/** Only now it is worth it to shove somebody out of a spot. */
const pushingSeconds = 1.1;

/** Plays Bratfett with nothing but the keys a player has. */
export function createFryingPanBot(
  pan: Pan,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  let knownWave = -1;
  let noticesAt = 0;
  let looksAt = -Infinity;
  let goal: Spot | undefined;
  let willJump = false;

  /** The closest spot that is not full yet, as far as anybody can tell. */
  function chooseSpot(
    me: Pawn,
    pawns: readonly Pawn[],
    spots: readonly Spot[],
  ): Spot | undefined {
    const rate = (spot: Spot) => {
      const way = findDistance(spot, me);
      const faster = pawns.filter(
        (pawn, index) =>
          index !== position &&
          !hasFallen(pawn) &&
          findDistance(spot, pawn) < way,
      ).length;
      const crowd = Math.max(0, faster - spot.room + 1);
      return way / walkSpeed + 0.9 * crowd + 0.3 * random();
    };
    const [best] = spots
      .map((spot) => ({ spot, rating: rate(spot) }))
      .toSorted((one, other) => one.rating - other.rating);
    return best?.spot;
  }

  return (pawns, step) => {
    const me = pawns[position];
    const wave = findWave(step);
    if (!me || hasFallen(me) || !wave || pan.details.isOver) return idle;
    if (wave.number !== knownWave) {
      knownWave = wave.number;
      noticesAt = step + weakness.reaction * (0.6 + 0.8 * random());
      willJump = random() < weakness.agility;
      goal = undefined;
    }
    if (step < noticesAt) return walkTo({ x: 0, z: 0 }, me, 1.5);
    const spots = pan.spotsAt(step);
    if (step >= looksAt || !goal) {
      looksAt = step + weakness.attention * (0.6 + 0.8 * random());
      goal = chooseSpot(me, pawns, spots);
    }
    // Between two waves, the middle is close to everything.
    if (!goal || spots.length === 0) {
      return walkTo({ x: 0, z: 0 }, me, 1.5);
    }
    const distance = findDistance(goal, me);
    const isInside = distance <= goal.radius;
    const seconds = (wave.glowsAt - step) / stepsPerSecond;
    const others = pawns.filter(
      (pawn, index) =>
        index !== position &&
        goal !== undefined &&
        !hasFallen(pawn) &&
        findDistance(pawn, goal) < goal.radius + 0.4,
    ).length;
    const isCrowded = others >= goal.room;
    if (isCrowded && distance < goal.radius + 1.3 && seconds < pushingSeconds) {
      const push = findShoveAtNearest(position, pawns);
      if (push && random() < weakness.aggression) return push;
    }
    const walk = walkTo(goal, me, isInside ? weakness.tolerance : 0.1);
    const isRightMoment = step === wave.glowsAt - 1;
    const isLate = !isInside && (isRightMoment || isGlowing(step));
    return { ...walk, jump: isLate && willJump };
  };
}

function walkTo(
  goal: { x: number; z: number },
  me: Pawn,
  tolerance: number,
): Input {
  const directionTo = (missing: number) =>
    Math.abs(missing) < tolerance ? 0 : Math.sign(missing);
  return {
    ...idle,
    x: directionTo(goal.x - me.x),
    z: directionTo(goal.z - me.z),
  };
}
