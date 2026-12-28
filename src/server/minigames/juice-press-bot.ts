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
import { unpackKeys } from "../../shared/vehicle.ts";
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
  /** In steps, how old everything is that it sees. */
  reaction: number;
  /** In meters, how far from the light somebody has to be to be worth a plate. */
  care: number;
  /** How likely it is in every step to use a good moment. */
  calm: number;
}

const operatorWeaknesses: Record<BotStrength, OperatorWeaknesses> = {
  WEAK: { reaction: 15, care: 0, calm: 0.05 },
  AVERAGE: { reaction: 12, care: 0, calm: 0.035 },
  STRONG: { reaction: 7, care: 0.4, calm: 0.25 },
};

/** Everything as it was a while ago, because nobody sees faster than that. */
class Memory {
  readonly #reaction: number;
  readonly #seen: (readonly Pawn[])[] = [];

  constructor(reaction: number) {
    this.#reaction = Math.round(reaction);
  }

  look(pawns: readonly Pawn[]): readonly Pawn[] {
    this.#seen.push(pawns);
    if (this.#seen.length > this.#reaction + 1) this.#seen.shift();
    return this.#seen[0] ?? pawns;
  }
}

function createOperator(
  readDetails: ReadDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { reaction, care, calm } = operatorWeaknesses[strength];
  const { figureCount } = readDetails();
  const plateCount = countPlates(figureCount);
  const memory = new Memory(reaction);
  let turnsAt = 0;
  let direction: Spot = { x: 1, z: 0 };
  /** For how many steps it wants to move this plate before it drops it. */
  let patience = 0;
  let known = -1;

  return (pawns, step) => {
    const own = pawns[position];
    if (!own) return idle;
    const press = readPress(own);
    if (press.plate !== known) {
      known = press.plate;
      const left = juicePress.duration - step;
      const most = left / Math.max(1, plateCount - known) - cycleSteps;
      patience = juicePress.readySteps + Math.max(4, most) * random();
    }
    if (step >= turnsAt) {
      turnsAt = step + 12 + 14 * random();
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
    const seen = memory.look(pawns);
    const { missed, below } = countMissed(seen, pawns);
    const isGood = missed > 0 && (missed > below / 2 || missed > 1);
    const isTired = press.phaseSteps > patience && missed > 0;
    const isDone = press.phaseSteps > patience + 45;
    const wantsToDrop =
      press.phase === "UP" &&
      press.phaseSteps > juicePress.readySteps &&
      ((isGood && random() < calm) || isTired || isDone);
    const before = unpackKeys(press.keys);
    return { ...idle, ...direction, jump: wantsToDrop && !before.jump };
  };

  /** How many it would hit, as far as it can see. */
  function countMissed(seen: readonly Pawn[], pawns: readonly Pawn[]) {
    const holes = findHoles(pawns, readDetails().plates, position);
    let [missed, below] = [0, 0];
    seen.forEach((pawn, runner) => {
      if (isOperator(runner, figureCount)) return;
      if (findPressBelow(pawn.x, figureCount) !== position) return;
      if (pawn.staggerSteps > 6) return;
      below++;
      if (findWayToHole(pawn, holes) > juicePress.safeRadius + care) missed++;
    });
    return { missed, below };
  }
}

/** From one plate to the next, without any time to steer it. */
const cycleSteps =
  juicePress.fallSteps + juicePress.downSteps + juicePress.riseSteps;

interface RunnerWeaknesses {
  /** In steps, how old everything is that it sees. */
  reaction: number;
  /** In meters, how far from the middle it is satisfied. */
  sloppiness: number;
}

const runnerWeaknesses: Record<BotStrength, RunnerWeaknesses> = {
  WEAK: { reaction: 14, sloppiness: 0.6 },
  AVERAGE: { reaction: 11, sloppiness: 0.5 },
  STRONG: { reaction: 7, sloppiness: 0.32 },
};

function createRunner(
  readDetails: ReadDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { reaction, sloppiness } = runnerWeaknesses[strength];
  const { figureCount } = readDetails();
  const pressCount = countPresses(figureCount);
  const memory = new Memory(reaction);
  let input: Input = idle;
  let looksAt = 0;

  return (pawns, step) => {
    const pawn = pawns[position];
    const seen = memory.look(pawns);
    if (!pawn || step < looksAt) return input;
    looksAt = step + 1 + 3 * random();
    const { plates } = readDetails();
    const candidates = Array.from({ length: pressCount }, (_, press) =>
      findHoles(seen, plates, press).map((hole) => ({ hole, press })),
    ).flat();
    const costs = candidates.map(({ hole, press }) => {
      const way = findWayToHole(pawn, [hole]);
      const others = seen.filter(
        (other, at) =>
          at !== position &&
          !isOperator(at, figureCount) &&
          findWayToHole(other, [hole]) < Math.min(way, 1.1),
      ).length;
      const isElsewhere = press !== findPressBelow(pawn.x, figureCount);
      // Two fit in there easily, and everybody else has to squeeze in.
      return way + (others > 1 ? 3 : others * 0.4) + (isElsewhere ? 1.5 : 0);
    });
    const best = candidates[costs.indexOf(Math.min(...costs))];
    input = best ? walkTo(pawn, best.hole, sloppiness) : idle;
    return input;
  };
}

function walkTo(from: Spot, to: Spot, tolerance: number): Input {
  const [x, z] = [to.x - from.x, to.z - from.z];
  if (Math.hypot(x, z) < tolerance) return idle;
  const angle = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4);
  return {
    ...idle,
    x: Math.round(Math.cos(angle)),
    z: Math.round(Math.sin(angle)),
  };
}
