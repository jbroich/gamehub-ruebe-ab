import {
  countPlates,
  countPresses,
  findHoles,
  findPressBelow,
  findWayToHole,
  isOperator,
  juicePress,
  type JuicePressDetails,
  readPress,
  type Spot,
} from "../../shared/minigames/juice-press.ts";
import { idle, type Input, type Pawn } from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

type ReadDetails = () => JuicePressDetails;

/** Plays Saftpresse, on both sides. Sees nothing but what everybody sees. */
export function createJuicePressBot(
  readDetails: ReadDetails,
  options: BotOptions,
): Autopilot {
  const { figureCount } = readDetails();
  return isOperator(options.position, figureCount)
    ? createOperator(readDetails, options)
    : createRunner(readDetails, options);
}

interface OperatorWeaknesses {
  /** In steps, until it sees where everybody is. */
  reaction: number;
  /** In meters, how far from a hole somebody has to be to be worth a plate. */
  care: number;
  /** How well it uses its plates over time. Below 1, some are left over. */
  thrift: number;
}

const operatorWeaknesses: Record<BotStrength, OperatorWeaknesses> = {
  WEAK: { reaction: 9, care: 0, thrift: 0.6 },
  AVERAGE: { reaction: 5, care: 0.4, thrift: 0.85 },
  STRONG: { reaction: 2.5, care: 0.6, thrift: 0.95 },
};

/** Until the next plate can fall. */
const cycleSteps =
  juicePress.fallSteps + juicePress.downSteps + juicePress.riseSteps;

function createOperator(
  readDetails: ReadDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { reaction, care, thrift } = operatorWeaknesses[strength];
  const { figureCount } = readDetails();
  const plateCount = countPlates(figureCount);
  let looksAt = 0;
  let turnsAt = 0;
  let direction: Spot = { x: 1, z: 0 };
  let wantsToDrop = false;

  return (pawns, step) => {
    const own = pawns[position];
    if (!own) return idle;
    const press = readPress(own);
    if (press.phase !== "UP") {
      wantsToDrop = false;
    } else if (step >= looksAt) {
      looksAt = step + reaction * (0.7 + 0.6 * random());
      const { missed, below } = countMissed(pawns);
      // So long, every plate may take if all of them are to be used.
      const left = juicePress.duration - step;
      const pace = (thrift * left) / (plateCount - press.plate);
      const isLate = press.phaseSteps > 0.7 * (pace - cycleSteps);
      // Everybody at once would be best, but nobody waits for that forever.
      const isGood = missed > 0 && (missed > below / 2 || isLate);
      wantsToDrop = isGood || press.phaseSteps > 1.3 * pace;
    }
    if (step >= turnsAt) {
      turnsAt = step + 8 + 9 * random();
      // Away from where most of them run to.
      const angle = Math.floor(random() * 8) * (Math.PI / 4);
      direction = {
        x: Math.round(Math.cos(angle)),
        z: Math.round(Math.sin(angle)),
      };
    }
    const { reach } = juicePress;
    if (Math.abs(press.x) >= reach.x && press.x * direction.x > 0) {
      direction = { ...direction, x: -direction.x };
    }
    if (Math.abs(press.z) >= reach.z && press.z * direction.z > 0) {
      direction = { ...direction, z: -direction.z };
    }
    return { ...idle, ...direction, jump: wantsToDrop && !press.isKeyDown };
  };

  /** How many would be hit if the plate fell now. */
  function countMissed(pawns: readonly Pawn[]) {
    const { plates } = readDetails();
    const holes = findHoles(pawns, plates, position);
    const seconds = juicePress.fallSteps / 30;
    let [missed, below] = [0, 0];
    pawns.forEach((pawn, runner) => {
      if (isOperator(runner, figureCount)) return;
      if (findPressBelow(pawn.x, figureCount) !== position) return;
      if (pawn.staggerSteps > 10) return;
      below++;
      const place = {
        x: pawn.x + pawn.velocityX * seconds * 0.6,
        z: pawn.z + pawn.velocityZ * seconds * 0.6,
      };
      // Nobody gets further than that until it is down.
      const way = findWayToHole(place, holes) - juicePress.safeRadius;
      if (way > care) missed++;
    });
    return { missed, below };
  }
}

interface RunnerWeaknesses {
  /** In steps, until it notices that the plate has turned. */
  reaction: number;
  /** In meters, how far from the middle it is satisfied. */
  sloppiness: number;
  /**
   * From 0 to 1, how much it waits where the plate usually is, instead of
   * following every turn.
   */
  calm: number;
}

const runnerWeaknesses: Record<BotStrength, RunnerWeaknesses> = {
  WEAK: { reaction: 10, sloppiness: 0.48, calm: 0.45 },
  AVERAGE: { reaction: 8, sloppiness: 0.4, calm: 0.6 },
  STRONG: { reaction: 6.2, sloppiness: 0.34, calm: 0.65 },
};

function createRunner(
  readDetails: ReadDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { reaction, sloppiness, calm } = runnerWeaknesses[strength];
  const { figureCount } = readDetails();
  const pressCount = countPresses(figureCount);
  let looksAt = 0;
  let input: Input = idle;
  /** Where the plates have been lately, on average. */
  const habits = Array.from({ length: pressCount }, () => ({ x: 0, z: 0 }));

  return (pawns, step) => {
    const pawn = pawns[position];
    habits.forEach((habit, press) => {
      const operator = pawns[press];
      if (!operator) return;
      const { x, z } = readPress(operator);
      habit.x += (x - habit.x) * 0.06;
      habit.z += (z - habit.z) * 0.06;
    });
    if (!pawn || step < looksAt) return input;
    looksAt = step + reaction * (0.5 + random());
    const { plates } = readDetails();
    const candidates = Array.from({ length: pressCount }, (_, press) =>
      findHoles(pawns, plates, press).map((hole) => ({ hole, press })),
    ).flat();
    const costs = candidates.map(({ hole, press }) => {
      const way = findWayToHole(pawn, [hole]);
      const others = pawns.filter(
        (other, at) =>
          at !== position &&
          !isOperator(at, figureCount) &&
          findWayToHole(other, [hole]) < Math.min(way, 1.1),
      ).length;
      const isElsewhere = press !== findPressBelow(pawn.x, figureCount);
      // Two fit into a hole, if they like each other.
      return way + (others > 1 ? 4 : others * 0.7) + (isElsewhere ? 1.5 : 0);
    });
    const best = candidates[costs.indexOf(Math.min(...costs))];
    if (!best) return (input = idle);
    const plate = readPress(pawns[best.press] as Pawn);
    const habit = habits[best.press] ?? plate;
    // Once it falls, only the plate itself matters.
    const trust = plate.phase === "FALLING" ? 0 : calm;
    const x = best.hole.x + trust * (habit.x - plate.x) - pawn.x;
    const z = best.hole.z + trust * (habit.z - plate.z) - pawn.z;
    if (Math.hypot(x, z) < sloppiness) return (input = idle);
    const angle = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4);
    input = {
      ...idle,
      x: Math.round(Math.cos(angle)),
      z: Math.round(Math.sin(angle)),
    };
    return input;
  };
}
