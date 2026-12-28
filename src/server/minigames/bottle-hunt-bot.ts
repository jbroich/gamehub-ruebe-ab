import {
  bottleHunt,
  type BottleHuntDetails,
  counterFromZ,
  counterToZ,
  findLoad,
  findMachines,
  findPace,
  isAtCounter,
} from "../../shared/minigames/bottle-hunt.ts";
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
  /** How many bottles it wants to have before it goes to the machine. */
  readonly fewest: number;
  readonly most: number;
  /** How likely it shoves in every step, for each bottle somebody would lose. */
  readonly malice: number;
  /** How likely it kicks in every step. */
  readonly temper: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { attention: 24, fewest: 2, most: 9, malice: 0.004, temper: 0.1 },
  AVERAGE: { attention: 16, fewest: 4, most: 8, malice: 0.009, temper: 0.2 },
  STRONG: { attention: 9, fewest: 5, most: 8, malice: 0.018, temper: 0.35 },
};

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.65;
/** So far out of the way, it is worth it to go after somebody with a tower. */
const huntRange = 3.2;
/** Whoever lurks closer to a machine than this wants the bottles of others. */
const robbingRange = 2.3;
const tolerance = 0.15;

interface Place {
  readonly x: number;
  readonly z: number;
}

/** Plays Pfandjagd with nothing but the keys a player has. */
export function createBottleHuntBot(
  rules: { readonly details: BottleHuntDetails },
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  let greed = drawGreed();
  let isDelivering = false;
  let goal: Place = { x: 0, z: 0 };
  const machines = findMachines(rules.details.figureCount);
  let favorite = 0;
  let looksAt = -Infinity;
  let knownLoad = 0;

  function drawGreed(): number {
    const { fewest, most } = weakness;
    return fewest + Math.floor(random() * (most - fewest + 1));
  }

  /** The machine that will have taken everything first. */
  function chooseMachine(me: Pawn, pawns: readonly Pawn[], pace: number) {
    const seconds = machines.map((machine, index) => {
      const way = findDistance(me, { x: machine.x, z: counterToZ }) / pace;
      const queue = pawns.filter(
        (pawn, other) => other !== position && isAtCounter(pawn, machine),
      ).length;
      // Whoever hangs around there without a bottle is up to something.
      const robbers = pawns.filter(
        (pawn, other) =>
          other !== position &&
          findLoad(pawn) < 2 &&
          findDistance(pawn, { x: machine.x, z: counterToZ }) < robbingRange,
      ).length;
      const isJammed = (rules.details.machines[index]?.kicksLeft ?? 0) > 0;
      const trouble = queue * 1.2 + robbers * 3.5 + (isJammed ? 1.5 : 0);
      return way + trouble + random() * 0.5;
    });
    return (seconds[0] ?? 0) <= (seconds[1] ?? 0) ? 0 : 1;
  }

  const isQueuing = (pawn: Pawn) =>
    machines.some((machine) => isAtCounter(pawn, machine));

  function findShove(me: Pawn, pawns: readonly Pawn[]): Input | undefined {
    if (me.shoveCoolDownSteps > 0 || me.staggerSteps > 0) return undefined;
    for (const [index, pawn] of pawns.entries()) {
      const distance = findDistance(me, pawn);
      if (index === position || distance > shoveRange) continue;
      const isInTheWay = isQueuing(pawn) && isDelivering;
      // Whoever comes close without a bottle wants the own ones.
      const isThreat = findLoad(pawn) < 2 && pawn.shoveCoolDownSteps === 0;
      const reasons =
        findLoad(pawn) +
        (isInTheWay ? 2 : 0) +
        (isThreat ? 4 * findLoad(me) : 0);
      if (random() > weakness.malice * reasons) continue;
      return { ...lookAt(me, pawn, distance), jump: false, shove: true };
    }
    return undefined;
  }

  function lookAround(me: Pawn, pawns: readonly Pawn[], step: number): void {
    looksAt = step + weakness.attention * (0.6 + 0.8 * random());
    const load = findLoad(me);
    const pace = walkSpeed * findPace(load);
    const { bottles } = rules.details;
    // The way to the machine, and the time it needs, has to fit in.
    favorite = chooseMachine(me, pawns, pace);
    const machineX = machines[favorite]?.x ?? 0;
    const wayBack = findDistance(me, { x: machineX, z: counterToZ }) / pace;
    const feeding = (load * bottleHunt.feedSteps) / stepsPerSecond;
    const left = (bottleHunt.lastStep - step) / stepsPerSecond;
    const isLate = load > 0 && left < wayBack + feeding + 1.5;
    const doubles =
      (bottleHunt.lastStep - bottleHunt.finalSteps - step) / stepsPerSecond;
    // Right before everything counts double, it waits with what it has.
    const isWaiting = doubles > 0 && doubles < 3 && strength !== "WEAK";
    if (load === 0) {
      if (isDelivering) greed = drawGreed();
      isDelivering = false;
    } else if (isLate || (load >= greed && !isWaiting)) isDelivering = true;
    if (isDelivering) {
      goal = { x: machineX, z: counterFromZ + 0.62 };
      return;
    }
    const target = pawns.find(
      (pawn, index) =>
        index !== position &&
        findLoad(pawn) >= 4 &&
        load < 3 &&
        findDistance(me, pawn) < huntRange,
    );
    if (target && random() < weakness.malice * 12) {
      goal = target;
      return;
    }
    let shortest = Infinity;
    for (const bottle of bottles) {
      const wait = Math.max(0, bottle.step - step) / stepsPerSecond;
      const way = findDistance(me, bottle) / pace;
      const rivals = pawns.filter(
        (pawn, index) =>
          index !== position && findDistance(pawn, bottle) < way * walkSpeed,
      ).length;
      const cost = Math.max(wait, way) + 0.5 * rivals + 0.3 * random();
      if (cost >= shortest) continue;
      shortest = cost;
      goal = bottle;
    }
    if (shortest === Infinity) goal = { x: 0, z: 0.8 };
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me || rules.details.isOver) return idle;
    const load = findLoad(me);
    // It does not take long to notice that there is one bottle more or less.
    if (load !== knownLoad) looksAt = Math.min(looksAt, step + 3);
    knownLoad = load;
    if (step >= looksAt) lookAround(me, pawns, step);
    const push = findShove(me, pawns);
    if (push) return push;
    const machine = machines[favorite];
    const isJammed = (rules.details.machines[favorite]?.kicksLeft ?? 0) > 0;
    if (isDelivering && machine && isAtCounter(me, machine)) {
      const canKick = me.shoveCoolDownSteps === 0;
      if (isJammed && canKick && random() < weakness.temper) {
        return { ...idle, z: -1, shove: true };
      }
      if (Math.abs(me.x - machine.x) < 0.5) return idle;
    }
    return walkTo(goal, me);
  };
}

function lookAt(me: Pawn, pawn: Pawn, distance: number) {
  return {
    x: Math.round((pawn.x - me.x) / Math.max(0.01, distance)),
    z: Math.round((pawn.z - me.z) / Math.max(0.01, distance)),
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

function findDistance(one: Place, other: Place): number {
  return Math.hypot(one.x - other.x, one.z - other.z);
}
