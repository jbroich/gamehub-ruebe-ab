import {
  distanceBetween,
  guardDog,
  type Yard,
} from "../../shared/minigames/guard-dog.ts";
import { hasCrossed, type Spot } from "../../shared/minigames/leash.ts";
import {
  idle,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** Plays Kettenhund with nothing but the keys a player has. */
export function createGuardDogBot(yard: Yard, options: BotOptions): Autopilot {
  return yard.isDog(options.position)
    ? createDogBot(yard, options)
    : createThiefBot(yard, options);
}

/** What makes a dog human. Times are in steps. */
interface DogWeaknesses {
  /** So late, it sees where everybody is. */
  reaction: number;
  /** How likely it bites in every step in which somebody is in reach. */
  aggression: number;
  /** How often it thinks about its chain before it runs. */
  foresight: number;
  /** Closer than this, it brings back what somebody has lost. */
  appetite: number;
}

const dogWeaknesses: Record<BotStrength, DogWeaknesses> = {
  WEAK: { reaction: 12, aggression: 0.1, foresight: 0.3, appetite: 1.2 },
  AVERAGE: { reaction: 10, aggression: 0.18, foresight: 0.65, appetite: 1.8 },
  STRONG: { reaction: 6, aggression: 0.32, foresight: 0.95, appetite: 2.2 },
};

/** A bit less than a bite reaches, because nobody estimates that perfectly. */
const biteRange = 1.7;
/** Around a trunk, there is this much room for a body. */
const detour = 1.15;
/** Nobody chases the same one forever. */
const shortestMood = 0.5 * stepsPerSecond;
const longestMood = 1.4 * stepsPerSecond;
const tolerance = 0.15;
/** It runs to where somebody will be after so many seconds. */
const foresight = 0.25;

function createDogBot(
  yard: Yard,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = dogWeaknesses[strength];
  const memory: (readonly Pawn[])[] = [];
  let isCareful = true;
  let moodEndsAt = -Infinity;
  let prey: number | undefined;

  /** What somebody is worth, or nothing if the chain is too short. */
  function judge(me: Pawn, thief: Pawn): number {
    const { loot = 0, pullSteps = 0 } = thief;
    const range = yard.rangeOf(position, me);
    const missing = distanceBetween(range, thief) - range.radius;
    if (missing > 1.2) return -Infinity;
    return (
      2 * loot +
      (pullSteps > 0 ? 2 : 0) -
      0.7 * distanceBetween(me, thief) +
      1.5 * random()
    );
  }

  function choosePrey(me: Pawn, seen: readonly Pawn[]): number | undefined {
    const [best] = seen
      .map((thief, index) => ({ index, worth: judge(me, thief) }))
      .slice(yard.dogCount)
      .filter(({ worth }) => worth > -Infinity)
      .toSorted((one, other) => other.worth - one.worth);
    return best?.index;
  }

  /** What lies right in front of its nose comes first. */
  function findScrap(me: Pawn): Spot | undefined {
    return yard.details.loose.find(
      (sausage) => distanceBetween(me, sausage) < weakness.appetite,
    );
  }

  /** Where it goes while nobody is worth the trouble. */
  function chooseRest(me: Pawn): Spot {
    const range = yard.rangeOf(position, me);
    const sausage = yard.details.loose.find(
      (spot) => distanceBetween(range, spot) < range.radius - 0.2,
    );
    if (sausage) return sausage;
    const anchor = yard.anchorOf(position);
    return { x: anchor.x, z: anchor.z + 2.2 };
  }

  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > weakness.reaction + 1) memory.shift();
    const me = pawns[position];
    const seen = memory[0];
    if (!me || !seen || me.staggerSteps > 0) return idle;
    if (step >= moodEndsAt) {
      moodEndsAt = step + drawInteger(random, shortestMood, longestMood);
      isCareful = random() < weakness.foresight;
      prey = choosePrey(me, seen);
    }
    const isAble = me.shoveCoolDownSteps === 0;
    const bitten = seen
      .slice(yard.dogCount)
      .find((thief) => distanceBetween(me, thief) < biteRange);
    if (bitten && isAble && random() < weakness.aggression) {
      const { x, z } = steer(me, bitten, 0);
      // Whoever is in the air can only be caught in the air.
      return { x, z, jump: bitten.y > 0.6, shove: true };
    }
    const target = prey === undefined ? undefined : seen[prey];
    const goal =
      findScrap(me) ??
      (target
        ? {
            x: target.x + target.velocityX * foresight,
            z: target.z + target.velocityZ * foresight,
          }
        : chooseRest(me));
    const way = isCareful ? planWay(yard, position, me, goal) : goal;
    return { ...idle, ...steer(me, way, tolerance) };
  };
}

/** Goes there without wrapping the chain around anything, if possible. */
function planWay(yard: Yard, dog: number, me: Pawn, goal: Spot): Spot {
  const bend = me.leash?.at(-1);
  const range = yard.rangeOf(dog, me);
  if (bend && bend.side !== 0) {
    const reach = distanceBetween(bend, goal);
    if (reach > range.radius || bend.halfTurns > 0) {
      // Back around the trunk, the way it came
      const out = { x: me.x - bend.x, z: me.z - bend.z };
      const length = Math.max(0.1, Math.hypot(out.x, out.z));
      const aside = { x: bend.side * out.z, z: -bend.side * out.x };
      const pull = Math.max(0, length - detour) / length;
      return {
        x: me.x + aside.x - out.x * pull * 0.6,
        z: me.z + aside.z - out.z * pull * 0.6,
      };
    }
  }
  // Behind every tree that would get into the way of the chain
  const pivot = { x: range.x, z: range.z };
  const caught = yard.posts.find((tree) => isInside(tree, pivot, me, goal));
  if (caught) {
    const out = { x: caught.x - pivot.x, z: caught.z - pivot.z };
    const length = Math.max(0.1, Math.hypot(out.x, out.z));
    return {
      x: caught.x - (out.x / length) * detour,
      z: caught.z - (out.z / length) * detour,
    };
  }
  // Nobody runs into the end of their own chain on purpose.
  const distance = distanceBetween(pivot, goal);
  const share = Math.min(1, (range.radius - 0.35) / Math.max(0.1, distance));
  return {
    x: pivot.x + (goal.x - pivot.x) * share,
    z: pivot.z + (goal.z - pivot.z) * share,
  };
}

function isInside(spot: Spot, ...corners: readonly [Spot, Spot, Spot]) {
  const sides = corners.map((from, index) => {
    const to = corners[(index + 1) % 3] as Spot;
    return Math.sign(
      (to.x - from.x) * (spot.z - from.z) - (to.z - from.z) * (spot.x - from.x),
    );
  });
  return sides.every((side) => side > 0) || sides.every((side) => side < 0);
}

/** What makes a thief human. Times are in steps. */
interface ThiefWeaknesses {
  reaction: number;
  /** How likely they jump in every step in which that would help. */
  agility: number;
  /** This far away, they already run from a dog that is after them. */
  caution: number;
  fewestSausages: number;
  mostSausages: number;
  /** How far they walk to another tree, just because they feel like it. */
  whim: number;
}

const thiefWeaknesses: Record<BotStrength, ThiefWeaknesses> = {
  WEAK: {
    reaction: 12,
    agility: 0.03,
    caution: 1.4,
    fewestSausages: 1,
    mostSausages: 4,
    whim: 4,
  },
  AVERAGE: {
    reaction: 10,
    agility: 0.08,
    caution: 2,
    fewestSausages: 2,
    mostSausages: 3,
    whim: 1.8,
  },
  STRONG: {
    reaction: 6,
    agility: 0.17,
    caution: 2.4,
    fewestSausages: 2,
    mostSausages: 3,
    whim: 1.2,
  },
};

function createThiefBot(
  yard: Yard,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = thiefWeaknesses[strength];
  const memory: (readonly Pawn[])[] = [];
  let tree = 0;
  let wanted = 0;
  let isHome = true;
  let moodEndsAt = -Infinity;

  function changeMood(me: Pawn, seen: readonly Pawn[], step: number): void {
    moodEndsAt = step + drawInteger(random, longestMood, 2.5 * longestMood);
    const { fewestSausages, mostSausages } = weakness;
    wanted = drawInteger(random, fewestSausages, mostSausages);
    const dogs = seen.slice(0, yard.dogCount);
    const worths = yard.plan.trees.map((spot, index) => {
      if ((yard.details.trees[index] ?? 0) === 0) return -Infinity;
      const closest = Math.min(
        ...dogs.map((dog) => distanceBetween(dog, spot)),
      );
      const home = findClosest(yard.plan.barrows, spot);
      // One bite is enough for everybody who stands there.
      const crowd = seen.filter(
        (other, thief) =>
          !yard.isDog(thief) &&
          thief !== position &&
          distanceBetween(other, spot) < guardDog.treeReach + 0.3,
      );
      return (
        0.35 * Math.min(4, closest) -
        distanceBetween(me, spot) -
        0.6 * distanceBetween(spot, home) -
        2.5 * crowd.length +
        weakness.whim * random()
      );
    });
    tree = worths.indexOf(Math.max(...worths));
  }

  /** How close the closest dog is that could still get here. */
  function findDanger(me: Pawn, dogs: readonly Pawn[]) {
    const [closest] = dogs
      .map((dog, index) => {
        const { radius, ...pivot } = yard.rangeOf(index, dog);
        const isSafe = distanceBetween(pivot, me) > radius + 1.3;
        const distance = isSafe ? Infinity : distanceBetween(dog, me);
        return { dog, distance };
      })
      .toSorted((one, other) => one.distance - other.distance);
    return closest;
  }

  /** Whether a chain is about to hit the legs. */
  function isAboutToTrip(me: Pawn, dogs: readonly Pawn[]): boolean {
    const later = (pawn: Pawn): Pawn => ({
      ...pawn,
      x: pawn.x + pawn.velocityX * 0.13,
      z: pawn.z + pawn.velocityZ * 0.13,
    });
    return dogs.some(
      (dog, index) =>
        yard.isTaut(index, dog) &&
        hasCrossed(
          yard.chainOf(index, dog),
          yard.chainOf(index, later(dog)),
          me,
          later(me),
          guardDog.spareChain,
        ),
    );
  }

  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > weakness.reaction + 1) memory.shift();
    const me = pawns[position];
    const seen = memory[0];
    if (!me || !seen || me.staggerSteps > 0) return idle;
    const dogs = seen.slice(0, yard.dogCount);
    const { loot = 0 } = me;
    const isEmpty = (yard.details.trees[tree] ?? 0) === 0;
    if (step >= moodEndsAt || isEmpty) changeMood(me, seen, step);
    if (loot === 0 && !isHome) {
      // Something got lost, or arrived. Time for another idea
      isHome = true;
      changeMood(me, seen, step);
    } else if (loot > 0) isHome = false;

    const danger = findDanger(me, dogs);
    const distance = danger?.distance ?? Infinity;
    const isHunted = danger !== undefined && isComing(danger.dog, me);
    const isBiting =
      isHunted &&
      distance < biteRange + 0.3 &&
      danger.dog.shoveCoolDownSteps === 0;
    // Whoever jumps lets go of the sausage, so a chain has to be worth it.
    const isPulling = (me.pullSteps ?? 0) > 0;
    const isInTrouble = isBiting || (!isPulling && isAboutToTrip(me, dogs));
    const jump = isInTrouble && random() < weakness.agility;
    // Nobody is faster than a dog, so whoever has nothing to lose stays there.
    const isLeaving = isHunted && distance < weakness.caution;
    const isDone = loot >= wanted || (isLeaving && loot > 0);
    const goal = isDone
      ? findClosest(yard.plan.barrows, me)
      : chooseGoal(me, dogs);
    return { ...idle, ...walkAround(yard, me, goal), jump };
  };

  function chooseGoal(me: Pawn, dogs: readonly Pawn[]): Spot {
    const near = yard.details.loose.filter((sausage) => {
      const distance = distanceBetween(me, sausage);
      // Whatever a dog gets to first is only a bait.
      const isBait = dogs.some(
        (dog) => distanceBetween(dog, sausage) < distance + 1,
      );
      return distance < 2.2 && !isBait;
    });
    if (near.length > 0) return findClosest(near, me);
    const spot = yard.plan.trees[tree] ?? me;
    if (distanceBetween(me, spot) < guardDog.treeReach - 0.2) return me;
    return spot;
  }
}

/** Whether a dog runs towards somebody, and not after somebody else. */
function isComing(dog: Pawn, me: Pawn): boolean {
  const way = { x: me.x - dog.x, z: me.z - dog.z };
  const ahead = way.x * dog.velocityX + way.z * dog.velocityZ;
  const speed = Math.hypot(dog.velocityX, dog.velocityZ);
  return ahead > 0.75 * speed * Math.hypot(way.x, way.z) && speed > 1;
}

function findClosest(spots: readonly Spot[], me: Spot): Spot {
  return spots.reduce((best, spot) =>
    distanceBetween(me, spot) < distanceBetween(me, best) ? spot : best,
  );
}

/** Straight there, but around whatever tree is in the way. */
function walkAround(yard: Yard, me: Pawn, goal: Spot): Pick<Input, "x" | "z"> {
  const way = { x: goal.x - me.x, z: goal.z - me.z };
  const length = Math.hypot(way.x, way.z);
  if (length < tolerance) return { x: 0, z: 0 };
  const [x, z] = [way.x / length, way.z / length];
  for (const tree of yard.posts) {
    const [toX, toZ] = [tree.x - me.x, tree.z - me.z];
    const along = toX * x + toZ * z;
    const beside = toX * z - toZ * x;
    const isInTheWay = along > 0 && along < 1.6 && along < length - 0.9;
    if (!isInTheWay || Math.abs(beside) > 0.85) continue;
    const side = beside > 0 ? -1 : 1;
    const aside = { x: tree.x + side * z * 1.1, z: tree.z - side * x * 1.1 };
    return steer(me, aside, tolerance);
  }
  return steer(me, goal, tolerance);
}

/** The keys that lead closest to a goal, which are one of eight directions. */
function steer(me: Spot, goal: Spot, near: number): Pick<Input, "x" | "z"> {
  const way = { x: goal.x - me.x, z: goal.z - me.z };
  const length = Math.hypot(way.x, way.z);
  if (length <= near) return { x: 0, z: 0 };
  return {
    x: Math.round(way.x / length) + 0,
    z: Math.round(way.z / length) + 0,
  };
}
