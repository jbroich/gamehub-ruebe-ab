import {
  countGuards,
  findGaps,
  findSpots,
  floodlight,
  type FloodlightDetails,
  isGuard,
  readBeams,
  type Spot,
} from "../../shared/minigames/floodlight.ts";
import {
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

type ReadDetails = () => FloodlightDetails;

/** Plays Flutlicht, on both sides. Sees nothing but what everybody sees. */
export function createFloodlightBot(
  readDetails: ReadDetails,
  options: BotOptions,
): Autopilot {
  const { figureCount } = readDetails();
  return isGuard(options.position, figureCount)
    ? createGuard(readDetails, options)
    : createThief(readDetails, options);
}

interface GuardWeaknesses {
  /** In steps, until it notices that something has changed. */
  reaction: number;
  /** In meters, by how much it misses. */
  blur: number;
  /** In meters, how much further another light may be, to leave one in place. */
  loyalty: number;
}

const guardWeaknesses: Record<BotStrength, GuardWeaknesses> = {
  WEAK: { reaction: 13, blur: 0.8, loyalty: 0 },
  AVERAGE: { reaction: 9, blur: 0.5, loyalty: 2 },
  STRONG: { reaction: 6, blur: 0.25, loyalty: 3 },
};

/** So long, a guard thinks that the same thing will happen again. */
const memorySteps = 5 * stepsPerSecond;

const distanceOf = (one: Spot, other: Spot) =>
  Math.hypot(one.x - other.x, one.z - other.z);

function createGuard(
  readDetails: ReadDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { reaction, blur, loyalty } = guardWeaknesses[strength];
  const { figureCount } = readDetails();
  const gaps = findGaps(figureCount);
  const guardCount = countGuards(figureCount);
  let goal: Spot | undefined;
  let light = 0;
  let victim: number | undefined;
  const catches: (Spot & { step: number })[] = [];
  let latestCatch = 0;
  let looksAt = 0;
  let wasDown = false;

  return (pawns, step) => {
    const own = pawns[position];
    if (!own) return idle;
    const { spots, active } = readBeams(own);
    if (step >= looksAt) {
      looksAt = step + reaction * (0.7 + 0.6 * random());
      rememberCatches(pawns);
      const target = findTarget(pawns, step);
      if (target) {
        goal = {
          x: target.x + blur * (random() + random() - 1),
          z: target.z + blur * (random() + random() - 1),
        };
        const costs = findCosts(own, target, pawns, step);
        light = costs.indexOf(Math.min(...costs));
      }
    }
    if (light !== active) {
      wasDown = !wasDown;
      return { ...idle, jump: wasDown };
    }
    wasDown = false;
    const spot = spots[active];
    return spot && goal ? steerTo(spot, goal, 0.25) : idle;
  };

  /** What it would take a guard to move each of their lights there. */
  function findCosts(
    guard: Pawn,
    target: Spot,
    pawns: readonly Pawn[],
    step: number,
  ): number[] {
    const { spots, active } = readBeams(guard);
    return spots.map(
      (spot, index) =>
        distanceOf(spot, target) +
        1.4 * ((index - active + spots.length) % spots.length) +
        loyalty * countKeptAway(pawns, spot) +
        // Never change a light that works.
        2 * loyalty * countCatches(spot, step),
    );
  }

  /** How often somebody was caught there lately. Many never learn. */
  function countCatches(spot: Spot, step: number): number {
    return catches.filter(
      (one) => step - one.step < memorySteps && distanceOf(one, spot) < 1.5,
    ).length;
  }

  function rememberCatches(pawns: readonly Pawn[]): void {
    for (const news of readDetails().news) {
      const pawn = pawns[news.position];
      if (news.kind !== "BLINDED" || news.step <= latestCatch || !pawn)
        continue;
      latestCatch = news.step;
      const isInGap = Math.abs(pawn.z - floodlight.containers.z) < 1.4;
      if (isInGap) catches.push({ x: pawn.x, z: pawn.z, step: news.step });
    }
  }

  /** How many others would run through if this light was not there. */
  function countKeptAway(pawns: readonly Pawn[], spot: Spot): number {
    return pawns.filter(
      (pawn, thief) =>
        thief >= guardCount && thief !== victim && distanceOf(pawn, spot) < 2.4,
    ).length;
  }

  /** Whoever is worth it most, and where they will be in a moment. */
  function findTarget(pawns: readonly Pawn[], step: number): Spot | undefined {
    const { thieves } = readDetails();
    const { containers, dazedSteps, graceSteps } = floodlight;
    const spots = findSpots(pawns, figureCount);
    let best: { thief: number; worth: number; place: Spot } | undefined;
    pawns.forEach((pawn, thief) => {
      if (thief < guardCount) return;
      const { hasLoot, blindedAt = -Infinity } = thieves[thief] ?? {};
      if (step - blindedAt < dazedSteps + graceSteps * 0.6) return;
      const place = {
        x: pawn.x + pawn.velocityX * 0.22,
        z: pawn.z + pawn.velocityZ * 0.22,
      };
      const isInside = pawn.z < containers.z;
      if (!hasLoot && !isInside && pawn.z > containers.z + 1.9) return;
      const gap = gaps.toSorted(
        (one, other) => Math.abs(one - place.x) - Math.abs(other - place.x),
      )[0];
      // Whoever wants out has to get through a gap.
      const isOnTheWayOut = hasLoot && isInside && gap !== undefined;
      const ahead = isOnTheWayOut
        ? { x: (place.x + gap) / 2, z: (place.z + containers.z) / 2 }
        : place;
      // Somebody else may already have a light on them.
      const others = spots.filter(
        (spot) => distanceOf(spot, pawn) < floodlight.light.radius,
      ).length;
      // Whoever has a light to spare goes there, and not both of them.
      const [own = 0, colleague = Infinity] = [
        pawns[position],
        ...pawns.slice(0, guardCount).filter((_, at) => at !== position),
      ].map((guard) =>
        guard ? Math.min(...findCosts(guard, ahead, pawns, step)) : Infinity,
      );
      const worth =
        (hasLoot ? 3 : isInside ? 1 : 1.6) -
        0.5 * Math.max(0, own - colleague) +
        // Whoever changes their mind all the time catches nobody.
        (thief === victim ? 0.9 : 0) -
        Math.min(...spots.map((spot) => distanceOf(spot, ahead))) * 0.25 -
        (others > 0 ? 0 : 0.2);
      if (!best || worth > best.worth) {
        best = { thief, worth, place: ahead };
      }
    });
    victim = best?.thief;
    return best?.place;
  }
}

function steerTo(from: Spot, to: Spot, tolerance: number): Input {
  const [x, z] = [to.x - from.x, to.z - from.z];
  if (Math.hypot(x, z) < tolerance) return idle;
  // Only the eight directions that a keyboard has.
  const angle = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4);
  return {
    ...idle,
    x: Math.round(Math.cos(angle)),
    z: Math.round(Math.sin(angle)),
  };
}

interface ThiefWeaknesses {
  reaction: number;
  /** In meters, how much air it wants between itself and a light. */
  respect: number;
  /** In seconds, how long it waits before it tries somewhere else. */
  patience: number;
  /** How often it runs although it should not. */
  haste: number;
}

const thiefWeaknesses: Record<BotStrength, ThiefWeaknesses> = {
  WEAK: { reaction: 12, respect: 0.1, patience: 0.9, haste: 0.3 },
  AVERAGE: { reaction: 8, respect: 0.4, patience: 0.6, haste: 0.2 },
  STRONG: { reaction: 5, respect: 0.7, patience: 0.4, haste: 0.1 },
};

function createThief(
  readDetails: ReadDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { reaction, respect, patience, haste } = thiefWeaknesses[strength];
  const { figureCount } = readDetails();
  const gaps = findGaps(figureCount);
  const { containers, light, loot, safeZ } = floodlight;
  let looksAt = 0;
  let gap = gaps[Math.floor(random() * gaps.length)] ?? 0;
  let tiredFrom = 0;
  let input: Input = idle;

  return (pawns, step) => {
    const pawn = pawns[position];
    if (!pawn || step < looksAt) return input;
    looksAt = step + reaction * (0.5 + 0.5 * random());
    const { thieves } = readDetails();
    const hasLoot = thieves[position]?.hasLoot ?? false;
    const spots = findSpots(pawns, figureCount);
    const isInside = pawn.z < containers.z;
    const wantsIn = !hasLoot;
    input = steerTo(pawn, chooseGoal(), 0.12);
    return input;

    function chooseGoal(): Spot {
      if (wantsIn === isInside) {
        return avoid(
          wantsIn ? findLoot() : { x: pawn?.x ?? 0, z: safeZ + 0.4 },
        );
      }
      return passGap();
    }

    function findLoot(): Spot {
      const places = loot.places.map((x) => ({ x, z: loot.z + 0.5 }));
      const here = pawn ?? { x: 0, z: 0 };
      return places.toSorted(
        (one, other) =>
          distanceOf(one, here) +
          danger(one) -
          distanceOf(other, here) -
          danger(other),
      )[0] as Spot;
    }

    /** How little anybody would like to be there. */
    function danger(at: Spot): number {
      const nearest = Math.min(...spots.map((spot) => distanceOf(spot, at)));
      return Math.max(0, light.radius + respect - nearest);
    }

    /** Waits in front of a gap until the way is free, or tries another one. */
    function passGap(): Spot {
      const { x, z } = pawn as Pawn;
      const direction = wantsIn ? -1 : 1;
      const front = containers.z - direction * (containers.halfDepth + 0.95);
      const beyond = containers.z + direction * (containers.halfDepth + 1);
      const isInGap = Math.abs(z - containers.z) < containers.halfDepth + 0.35;
      // Once in there, running on is faster than running back.
      if (isInGap && Math.abs(x - gap) < 1) return { x: gap, z: beyond };
      const costOf = (one: number) =>
        Math.abs(one - x) * 0.4 +
        danger({ x: one, z: containers.z }) * 2 +
        // Not where everybody else already waits.
        countOthersAt(one) * 0.9 +
        (one === gap && step > tiredFrom ? 2.5 : 0);
      const best = gaps.toSorted(
        (one, other) => costOf(one) - costOf(other),
      )[0];
      if (best !== undefined && costOf(gap) > costOf(best) + 0.8) {
        gap = best;
        tiredFrom = step + patience * stepsPerSecond * (0.6 + 0.8 * random());
      }
      const isThere = Math.abs(x - gap) < 0.4;
      const isFree = danger({ x: gap, z: containers.z }) === 0;
      if (isThere && (isFree || random() < haste)) return { x: gap, z: beyond };
      return avoid({ x: gap, z: front });
    }

    function countOthersAt(at: number): number {
      return pawns.filter(
        (other, index) =>
          index !== position &&
          !isGuard(index, figureCount) &&
          Math.abs(other.x - at) < 0.9,
      ).length;
    }

    /** The same goal, but around the lights. */
    function avoid(goal: Spot): Spot {
      const here = pawn as Pawn;
      const near = spots.find(
        (spot) => distanceOf(spot, here) < light.radius + respect,
      );
      if (!near) return goal;
      const [awayX, awayZ] = [here.x - near.x, here.z - near.z];
      const length = Math.max(0.1, Math.hypot(awayX, awayZ));
      return {
        x: here.x + (1.4 * awayX) / length + 0.5 * Math.sign(goal.x - here.x),
        z: here.z + (1.4 * awayZ) / length + 0.7 * Math.sign(goal.z - here.z),
      };
    }
  };
}
