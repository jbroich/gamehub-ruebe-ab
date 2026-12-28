import {
  scrapMagnet,
  type Scrap,
  type Scrapyard,
} from "../../shared/minigames/scrap-magnet.ts";
import { idle, type Input, type Pawn } from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** So late, it notices what the others do. */
  reaction: number;
  /** An operator switches the current on this close to somebody, in meters. */
  range: number;
  /** Below this share of the battery, an operator lets go of the key. */
  reserve: number;
  /** So close to the hovering magnet, a runner with metal gets nervous. */
  fear: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { reaction: 13, range: 1.4, reserve: 0, fear: 1.6 },
  AVERAGE: { reaction: 11, range: 1.7, reserve: 0.05, fear: 2.2 },
  STRONG: { reaction: 8, range: 2.1, reserve: 0.1, fear: 2.7 },
};

type Steer = (me: Pawn, remembered: readonly Pawn[], step: number) => Input;

export function createScrapMagnetBot(
  yard: Scrapyard,
  options: BotOptions,
): Autopilot {
  const steer = yard.isOperator(options.position)
    ? createOperator(yard, options)
    : createCollector(yard, options);
  const { reaction } = weaknesses[options.strength];
  const memory: (readonly Pawn[])[] = [];
  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > reaction + 1) memory.shift();
    const me = pawns[options.position];
    if (!me) return idle;
    return steer(me, memory[0] ?? pawns, step);
  };
}

/** Drives above whoever carries the most, and switches the current on. */
function createOperator(
  yard: Scrapyard,
  { position, strength, random }: BotOptions,
): Steer {
  const { range, reserve } = weaknesses[strength];
  let offUntil = 0;

  /** Two of them need the same idea, so it only follows from what both see. */
  function findPrey(pawns: readonly Pawn[], step: number): Pawn | undefined {
    const { loads } = yard.stateAt(step - 1);
    const magnet = yard.findMagnet(pawns);
    const worth = (index: number) => {
      const pawn = pawns[index] as Pawn;
      const load = loads[index]?.length ?? 0;
      // Whoever has nothing yet will have something soon.
      return load * 1.6 - findDistance(pawn, magnet) * 0.7 + (load > 0 ? 3 : 0);
    };
    const [best] = [...pawns.keys()]
      .filter((index) => yard.isRunning(pawns[index] as Pawn, index))
      .toSorted((one, other) => worth(other) - worth(one));
    return best === undefined ? undefined : pawns[best];
  }

  return (me, remembered, step) => {
    const seen = remembered.with(position, me);
    const magnet = yard.findMagnet(position === 0 ? seen : remembered);
    const { loads } = yard.stateAt(step - 1);
    const prey = findPrey(remembered, step);
    const hangingCount = remembered.filter(
      (pawn, index) => !yard.isOperator(index) && pawn.ride,
    ).length;
    const isInReach = remembered.some(
      (pawn, index) =>
        yard.isRunning(pawn, index) &&
        (loads[index]?.length ?? 0) > 0 &&
        findDistance(pawn, magnet) < range + (magnet.onSteps > 0 ? 0.8 : 0),
    );
    if (magnet.onSteps === 0 && step < offUntil) return drive();
    const wantsCurrent =
      (isInReach || hangingCount > 0) && magnet.battery > reserve;
    if (!wantsCurrent && magnet.onSteps > 0) {
      offUntil = step + drawInteger(random, 6, 18);
    }
    return drive(wantsCurrent);

    function drive(jump = false): Input {
      const goal = hangingCount > 0 ? { x: 0, z: prey?.z ?? 0 } : prey;
      const steer = (missing: number) =>
        Math.abs(missing) < 0.25 ? 0 : Math.sign(missing);
      const isDriver = position === 0;
      return {
        ...idle,
        x: isDriver && goal ? steer(goal.x - magnet.x) : 0,
        z: isDriver && goal ? steer(goal.z - magnet.z) : 0,
        jump: yard.hasSwitch(position) && jump,
      };
    }
  };
}

/** Takes what lies around, and runs from what hangs above. */
function createCollector(
  yard: Scrapyard,
  { position, strength, random }: BotOptions,
): Steer {
  const { fear } = weaknesses[strength];
  let goal: Scrap | undefined;
  let wakesUpAt = 0;

  function chooseScrap(
    scraps: readonly Scrap[],
    me: Pawn,
    magnet: { x: number; z: number },
  ): void {
    const cost = (scrap: Scrap) =>
      findDistance(scrap, me) +
      Math.max(0, 3 - findDistance(scrap, magnet)) +
      1.5 * random();
    goal = scraps.toSorted((one, other) => cost(one) - cost(other))[0];
  }

  return (me, remembered, step) => {
    if (!yard.isRunning(me, position)) {
      goal = undefined;
      wakesUpAt = step + drawInteger(random, 2, 14);
      return idle;
    }
    if (step < wakesUpAt) return idle;
    const { scraps, loads } = yard.stateAt(step - 1);
    const load = loads[position]?.length ?? 0;
    const magnet = yard.findMagnet(remembered);
    const distance = findDistance(me, magnet);
    const isInDanger =
      load > 0 && magnet.onSteps > 0 && distance < yard.plan.reach + 0.4;
    if (isInDanger) {
      return towards(me.x - magnet.x || 0.1, me.z - magnet.z || 0.1);
    }
    if (load === scrapMagnet.fullLoad) {
      goal = undefined;
      const x = choosePress(yard, me, magnet) * (yard.pressX + 0.6);
      return avoid(me, { x, z: me.z * 0.4 }, magnet, fear);
    }
    if (!goal || !scraps.some(({ id }) => id === goal?.id)) {
      chooseScrap(scraps, me, magnet);
    }
    return goal ? avoid(me, goal, magnet, load > 0 ? fear : 0) : idle;
  };
}

/** The closer one, unless the magnet waits in front of it. */
function choosePress(yard: Scrapyard, me: Pawn, magnet: { x: number }): -1 | 1 {
  const cost = (side: number) => {
    const isGuarded = magnet.x * side > 0.8 && magnet.x * side > me.x * side;
    return yard.pressX - me.x * side + (isGuarded ? 4 : 0);
  };
  return cost(-1) < cost(1) ? -1 : 1;
}

/** Straight to the goal, but not right below the magnet. */
function avoid(
  me: Pawn,
  goal: { x: number; z: number },
  magnet: { x: number; z: number },
  fear: number,
): Input {
  let [x, z] = [goal.x - me.x, goal.z - me.z];
  const distance = Math.hypot(x, z) || 1;
  [x, z] = [x / distance, z / distance];
  const [awayX, awayZ] = [me.x - magnet.x, me.z - magnet.z];
  const near = Math.hypot(awayX, awayZ);
  if (near < fear && near > 0) {
    const push = (0.9 * (fear - near)) / near;
    [x, z] = [x + awayX * push, z + awayZ * push];
  }
  return towards(x, z);
}

/** The keys only know eight directions. */
function towards(x: number, z: number): Input {
  const longer = Math.max(Math.abs(x), Math.abs(z));
  const steer = (part: number) =>
    Math.abs(part) < 0.4 * longer ? 0 : Math.sign(part);
  return { ...idle, x: steer(x), z: steer(z) };
}

function findDistance(
  one: { x: number; z: number },
  other: { x: number; z: number },
): number {
  return Math.hypot(one.x - other.x, one.z - other.z);
}
