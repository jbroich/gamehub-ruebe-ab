import {
  scrapMagnet,
  type Scrap,
  type Scrapyard,
} from "../../shared/minigames/scrap-magnet.ts";
import {
  idle,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** So late, it notices what the others do. */
  reaction: number;
  /** An operator lets the magnet fall this far next to somebody at most. */
  patience: number;
  /** How many pieces a runner dares to carry. */
  greed: number;
  /** The share of falling magnets that a runner notices in time. */
  alertness: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { reaction: 11, patience: 1.25, greed: 3, alertness: 0.45 },
  AVERAGE: { reaction: 9, patience: 1, greed: 2, alertness: 0.65 },
  STRONG: { reaction: 7, patience: 0.85, greed: 2, alertness: 0.85 },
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

/** Hangs above whoever carries the most, and lets go. */
function createOperator(
  yard: Scrapyard,
  { position, strength, random }: BotOptions,
): Steer {
  const { patience } = weaknesses[strength];
  /** Two of them need the same idea, so it only follows from what both see. */
  function findPrey(pawns: readonly Pawn[], step: number): Pawn | undefined {
    const { loads } = yard.stateAt(step - 1);
    const magnet = yard.findMagnet(pawns);
    const worth = (index: number) => {
      const pawn = pawns[index] as Pawn;
      const distance = Math.hypot(pawn.x - magnet.x, pawn.z - magnet.z);
      const load = loads[index]?.length ?? 0;
      // Whoever has nothing yet will have something soon.
      return load * 1.6 - distance * 0.7 + (load > 0 ? 3 : 0);
    };
    const [best] = [...pawns.keys()]
      .filter((index) => !yard.isOperator(index))
      .filter((index) => pawns[index]?.staggerSteps === 0)
      .toSorted((one, other) => worth(other) - worth(one));
    return best === undefined ? undefined : pawns[best];
  }

  return (me, remembered, step) => {
    const prey = findPrey(remembered, step);
    if (!prey) return idle;
    const magnet = yard.findMagnet(
      [me, me].map((pawn, index) =>
        yard.operatorCount === 1 || index === position
          ? pawn
          : (remembered[index] ?? pawn),
      ),
    );
    // Where somebody will be once the magnet is down, more or less.
    const ahead = (scrapMagnet.fall / stepsPerSecond) * 0.55;
    const x = prey.x + prey.velocityX * ahead;
    const z = prey.z + prey.velocityZ * ahead;
    const [missingX, missingZ] = [x - magnet.x, z - magnet.z];
    const load = yard.stateAt(step - 1).loads[remembered.indexOf(prey)] ?? [];
    const isAbove =
      Math.hypot(missingX, missingZ) < patience * (yard.magnetRadius / 1.5);
    const steer = (missing: number) =>
      Math.abs(missing) < 0.25 ? 0 : Math.sign(missing);
    return {
      ...idle,
      x: steer(missingX),
      z: steer(missingZ),
      jump: isAbove && load.length > 0 && random() < 0.35,
    };
  };
}

/** Takes what lies around, and runs from what hangs above. */
function createCollector(
  yard: Scrapyard,
  { position, strength, random }: BotOptions,
): Steer {
  const { greed, alertness } = weaknesses[strength];
  let goal: Scrap | undefined;
  /** Everybody changes their mind now and then. */
  let wish = greed;
  let wakesUpAt = 0;
  /** The magnet that it has already thought about, and what came of it. */
  let danger = { step: -1, isNoticed: false };

  function chooseScrap(
    scraps: readonly Scrap[],
    me: Pawn,
    magnet: { x: number; z: number },
  ): void {
    const cost = ({ x, z }: Scrap) => {
      const way = Math.hypot(x - me.x, z - me.z);
      const near = Math.hypot(x - magnet.x, z - magnet.z);
      return way + Math.max(0, 3 - near) + 1.5 * random();
    };
    goal = scraps.toSorted((one, other) => cost(one) - cost(other))[0];
  }

  return (me, remembered, step) => {
    if (me.staggerSteps > 0) {
      goal = undefined;
      wakesUpAt = step + drawInteger(random, 2, 14);
      return idle;
    }
    if (step < wakesUpAt) return idle;
    const { scraps, loads } = yard.stateAt(step - 1);
    const load = loads[position]?.length ?? 0;
    const magnet = yard.findMagnet(remembered);
    const drop = yard.findLatestDrop(step - 1);
    if (drop && drop.step !== danger.step) {
      danger = { step: drop.step, isNoticed: random() < alertness };
    }
    const isFalling =
      drop !== undefined && step - drop.step < scrapMagnet.fall + 2;
    const isNoticed = danger.isNoticed && step - danger.step > 4;
    if (load > 0 && isFalling && isNoticed) {
      const [wayX, wayZ] = [me.x - drop.x, me.z - drop.z];
      if (Math.hypot(wayX, wayZ) < yard.magnetRadius + 0.4) {
        return { ...idle, x: Math.sign(wayX) || -1, z: Math.sign(wayZ) };
      }
    }
    if (load === 0 || goal === undefined) {
      wish = Math.max(1, greed - (random() < 0.3 ? 1 : 0));
    }
    const isOnTheWayHome = load >= wish;
    if (isOnTheWayHome) {
      goal = undefined;
      const x = choosePress(me, magnet) * (scrapMagnet.pressX + 0.6);
      return avoid(me, { x, z: me.z * 0.4 }, magnet, load);
    }
    if (!goal || !scraps.some(({ id }) => id === goal?.id)) {
      chooseScrap(scraps, me, magnet);
    }
    return goal ? avoid(me, goal, magnet, load) : idle;
  };
}

/** The closer one, unless the magnet waits in front of it. */
function choosePress(me: Pawn, magnet: { x: number }): -1 | 1 {
  const cost = (side: number) => {
    const isGuarded = magnet.x * side > 0.8 && magnet.x * side > me.x * side;
    return scrapMagnet.pressX - me.x * side + (isGuarded ? 4 : 0);
  };
  return cost(-1) < cost(1) ? -1 : 1;
}

/** Straight to the goal, but not right below the magnet. */
function avoid(
  me: Pawn,
  goal: { x: number; z: number },
  magnet: { x: number; z: number },
  load: number,
): Input {
  let [x, z] = [goal.x - me.x, goal.z - me.z];
  const distance = Math.hypot(x, z) || 1;
  [x, z] = [x / distance, z / distance];
  const [awayX, awayZ] = [me.x - magnet.x, me.z - magnet.z];
  const near = Math.hypot(awayX, awayZ);
  // Without any metal, nobody has to care.
  if (load > 0 && near < 2.4 && near > 0) {
    const push = (0.9 * (2.4 - near)) / near;
    [x, z] = [x + awayX * push, z + awayZ * push];
  }
  // The keys only know eight directions.
  const steer = (part: number) => (Math.abs(part) < 0.35 ? 0 : Math.sign(part));
  return { ...idle, x: steer(x), z: steer(z) };
}
