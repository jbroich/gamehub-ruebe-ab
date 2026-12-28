import {
  bottleHunt,
  type BottleHuntDetails,
  findLoad,
  findMachines,
  findPace,
  isAtCounter,
} from "../../shared/minigames/bottle-hunt.ts";
import { findDistance, type Place } from "../../shared/minigames/circle.ts";
import {
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
  walkSpeed,
} from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** So many steps pass until it looks around again. */
  readonly attention: number;
  /** So many steps after each bottle it wonders what to do next. */
  readonly hesitation: number;
  /** How many bottles it wants to have before it goes to a machine. */
  readonly fewest: number;
  readonly most: number;
  /** How likely it shoves in every step, for each bottle somebody would lose. */
  readonly malice: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { attention: 34, hesitation: 22, fewest: 2, most: 9, malice: 0.0004 },
  AVERAGE: { attention: 19, hesitation: 11, fewest: 3, most: 8, malice: 0.001 },
  STRONG: { attention: 10, hesitation: 4, fewest: 4, most: 8, malice: 0.002 },
};

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.65;
const tolerance = 0.15;

/** Plays Pfandjagd with nothing but the keys a player has. */
export function createBottleHuntBot(
  rules: { readonly details: BottleHuntDetails },
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  const machines = findMachines(rules.details.figureCount);
  let greed = drawGreed();
  let isDelivering = false;
  let goal: Place = { x: 0, z: 0 };
  let looksAt = -Infinity;
  let knownLoad = 0;

  function drawGreed(): number {
    const { fewest, most } = weakness;
    return fewest + Math.floor(random() * (most - fewest + 1));
  }

  /** The machine that will have taken everything first. */
  function chooseMachine(me: Pawn, pawns: readonly Pawn[], pace: number) {
    const [best] = machines
      .map((machine) => {
        const queue = pawns.filter(
          (pawn, other) =>
            other !== position &&
            findLoad(pawn) > 0 &&
            findDistance(pawn, machine.counter) < 2.4,
        ).length;
        const way = findDistance(me, machine.counter) / pace;
        return { machine, seconds: way + queue * 1.3 + random() * 0.6 };
      })
      .toSorted((one, other) => one.seconds - other.seconds);
    return best;
  }

  function findShove(me: Pawn, pawns: readonly Pawn[]): Input | undefined {
    if (me.shoveCoolDownSteps > 0 || me.staggerSteps > 0) return undefined;
    for (const [index, pawn] of pawns.entries()) {
      const distance = findDistance(me, pawn);
      if (index === position || distance > shoveRange) continue;
      if (random() > weakness.malice * findLoad(pawn)) continue;
      const [x, z] = [pawn.x - me.x, pawn.z - me.z];
      return {
        x: Math.round(x / Math.max(0.01, distance)),
        z: Math.round(z / Math.max(0.01, distance)),
        jump: false,
        shove: true,
      };
    }
    return undefined;
  }

  function lookAround(me: Pawn, pawns: readonly Pawn[], step: number): void {
    looksAt = step + weakness.attention * (0.6 + 0.8 * random());
    const load = findLoad(me);
    const pace = walkSpeed * findPace(load);
    const favorite = chooseMachine(me, pawns, pace);
    const feeding = (load * bottleHunt.feedSteps) / stepsPerSecond;
    const left = (bottleHunt.lastStep - step) / stepsPerSecond;
    const isLate = load > 0 && left < (favorite?.seconds ?? 0) + feeding + 1.5;
    if (load === 0) {
      if (isDelivering) greed = drawGreed();
      isDelivering = false;
    } else if (isLate || load >= greed) isDelivering = true;
    if (isDelivering && favorite) {
      goal = favorite.machine.counter;
      return;
    }
    let shortest = Infinity;
    for (const bottle of rules.details.bottles) {
      const wait = Math.max(0, bottle.step - step) / stepsPerSecond;
      const way = findDistance(me, bottle);
      // Where somebody else is closer, there is nothing left soon.
      const rivals = pawns.filter(
        (pawn, index) => index !== position && findDistance(pawn, bottle) < way,
      ).length;
      const cost = Math.max(wait, way / pace) + 0.6 * rivals + 0.4 * random();
      if (cost >= shortest) continue;
      shortest = cost;
      goal = bottle;
    }
    if (shortest === Infinity) goal = { x: 0, z: 0 };
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me || rules.details.isOver) return idle;
    const load = findLoad(me);
    if (load !== knownLoad) {
      const isFeeding = load > 0 && load < knownLoad;
      if (!isFeeding) {
        looksAt = Math.min(looksAt, step + weakness.hesitation * random());
      }
    }
    knownLoad = load;
    if (step >= looksAt) lookAround(me, pawns, step);
    const push = findShove(me, pawns);
    if (push) return push;
    const isThere = machines.some(
      (machine) =>
        isAtCounter(me, machine) && findDistance(goal, machine.counter) < 0.1,
    );
    if (isDelivering && isThere && findDistance(me, goal) < 0.7) return idle;
    return walkTo(goal, me);
  };
}

function walkTo(to: Place, me: Pawn): Input {
  const directionTo = (missing: number) =>
    Math.abs(missing) < tolerance ? 0 : Math.sign(missing);
  return {
    ...idle,
    x: directionTo(to.x - me.x),
    z: directionTo(to.z - me.z),
  };
}
