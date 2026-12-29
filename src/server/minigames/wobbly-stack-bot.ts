import {
  columnCount,
  layerOf,
  settleStack,
  type Stack,
} from "../../shared/minigames/barrel-stack.ts";
import {
  findRisk,
  findTurnSteps,
  handOf,
  type Course,
  type Situation,
} from "../../shared/minigames/wobbly-stack.ts";
import { idle, type Input } from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How far it misjudges what a barrel would do, compared to a fall. */
  misjudgment: number;
  /** How long it looks at the stack before it does anything. */
  thinking: readonly [shortest: number, longest: number];
  /** From one key to the next one. */
  pressing: number;
  /** How long it is ready to wait until the stack sways away from it. */
  patience: number;
  /** By how much it misses the moment it has waited for. */
  slip: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    misjudgment: 0.95,
    thinking: [20, 44],
    pressing: 10,
    patience: 0,
    slip: 12,
  },
  AVERAGE: {
    misjudgment: 0.65,
    thinking: [18, 38],
    pressing: 8,
    patience: 20,
    slip: 9,
  },
  STRONG: {
    misjudgment: 0.35,
    thinking: [16, 34],
    pressing: 7,
    patience: 30,
    slip: 5,
  },
};

/** Between two moments it compares while it waits. */
const waitStep = 10;
/** Up to this strain, a stack that shakes scares no bot. */
const boldness = 0.75;
/** Before time is up, it pulls whatever it has. */
const spareSteps = 6;

interface Plan {
  readonly slot: number;
  /** Not before this step. */
  readonly pullsAt: number;
}

/** Plays Wackelstapel with nothing but the keys a player has. */
export function createWobblyStackBot(
  course: Course,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { misjudgment, thinking, pressing, patience, slip } =
    weaknesses[strength];
  const [shortest, longest] = thinking;
  let turnBegan = -1;
  let plan: Plan | undefined;
  let nextPressAt = 0;

  function makePlan(situation: Situation, slot: number, step: number): Plan {
    const { stack } = situation;
    let best: Plan = { slot, pullsAt: step };
    let leastRegret = Infinity;
    const start = drawInteger(random, shortest, longest);
    const ahead: Stack[] = [stack];
    const imagineStack = (steps: number): Stack => {
      while (ahead.length <= steps) {
        ahead.push(settleStack(ahead.at(-1) ?? stack));
      }
      return ahead[steps] ?? stack;
    };
    for (const [target, isThere] of stack.barrels.entries()) {
      if (!isThere) continue;
      // Nobody is sure about a barrel, and that does not change by waiting.
      const doubt = misjudgment * (random() + random() - 1);
      const reachedAt = start + pressing * countKeys(slot, target);
      for (let wait = 0; wait <= patience; wait += waitStep) {
        const worry = findRisk(
          { ...situation, stack: imagineStack(reachedAt + wait) },
          target,
        );
        // As long as it holds, nobody has to be ashamed of a stack that shakes.
        const regret = Math.max(0, worry + doubt - boldness);
        if (regret >= leastRegret) continue;
        leastRegret = regret;
        best = { slot: target, pullsAt: step + reachedAt + wait };
      }
    }
    nextPressAt = step + start;
    const delay = drawInteger(random, 0, slip);
    return { ...best, pullsAt: best.pullsAt + delay };
  }

  return (pawns, step) => {
    const situation = course.at(step - 1);
    const { phase, turn, since } = situation;
    const pawn = pawns[position];
    if (!pawn || phase !== "CHOOSING" || turn !== position) return idle;
    const { slot } = handOf(pawn, position);
    if (since !== turnBegan || !plan) {
      turnBegan = since;
      plan = makePlan(situation, slot, step);
    }
    if (step < nextPressAt) return idle;
    const isLate = step - since > findTurnSteps(situation) - spareSteps;
    if (slot === plan.slot || isLate) {
      return { ...idle, jump: step >= plan.pullsAt || isLate };
    }
    nextPressAt = step + pressing;
    return pointTowards(slot, plan.slot);
  };
}

function countKeys(from: number, to: number): number {
  const rows = Math.abs(layerOf(from) - layerOf(to));
  return rows + Math.abs((from % columnCount) - (to % columnCount));
}

function pointTowards(from: number, to: number): Input {
  const rows = layerOf(to) - layerOf(from);
  // Up is away from the camera, as in every other game.
  if (rows !== 0) return { ...idle, z: -Math.sign(rows) };
  return { ...idle, x: Math.sign(to - from) };
}
