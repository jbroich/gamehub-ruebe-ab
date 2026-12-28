import {
  columnCount,
  findStrain,
  foreseeStrain,
  layerOf,
  settleStack,
  takeBarrel,
  type Stack,
} from "../../shared/minigames/barrel-stack.ts";
import {
  handOf,
  sideOf,
  wobblyStack,
  type Course,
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
  /** How much it cares about what is left for the other one. */
  cunning: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    misjudgment: 0.75,
    thinking: [10, 30],
    pressing: 9,
    patience: 0,
    cunning: 0,
  },
  AVERAGE: {
    misjudgment: 0.4,
    thinking: [8, 22],
    pressing: 7,
    patience: 9,
    cunning: 0.4,
  },
  STRONG: {
    misjudgment: 0.18,
    thinking: [8, 22],
    pressing: 6,
    patience: 18,
    cunning: 1,
  },
};

/** So far ahead, it imagines what happens after it has pulled. */
const foresightSteps = 34;
/** Between two moments it compares while it waits. */
const waitStep = 9;
/** Up to this strain, a stack that shakes scares no bot. */
const boldness = 0.55;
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
  const { misjudgment, thinking, pressing, patience, cunning } =
    weaknesses[strength];
  const [shortest, longest] = thinking;
  let turnBegan = -1;
  let plan: Plan | undefined;
  let nextPressAt = 0;

  function makePlan(stack: Stack, slot: number, step: number): Plan {
    let best: Plan = { slot, pullsAt: step };
    let leastRegret = Infinity;
    const start = drawInteger(random, shortest, longest);
    for (const [target, isThere] of stack.barrels.entries()) {
      if (!isThere) continue;
      // Nobody is sure about a barrel, and that does not change by waiting.
      const doubt = misjudgment * (random() + random() - 1);
      const malice = cunning * findOutlook(stack, target);
      const reachedAt = start + pressing * countKeys(slot, target);
      for (let wait = 0; wait <= patience; wait += waitStep) {
        const worry = imagine(stack, target, reachedAt + wait, position);
        // As long as it holds, nobody has to be ashamed of a stack that shakes.
        const risk = 3 * Math.max(0, worry + doubt - boldness);
        if (risk - malice >= leastRegret) continue;
        leastRegret = risk - malice;
        best = { slot: target, pullsAt: step + reachedAt + wait };
      }
    }
    nextPressAt = step + start;
    return best;
  }

  return (pawns, step) => {
    const { phase, turn, since, stack } = course.at(step - 1);
    const pawn = pawns[position];
    if (!pawn || phase !== "CHOOSING" || turn !== position) return idle;
    const { slot } = handOf(pawn, position);
    if (since !== turnBegan || !plan) {
      turnBegan = since;
      plan = makePlan(stack, slot, step);
    }
    if (step < nextPressAt) return idle;
    const isLate = step - since > wobblyStack.turnSteps - spareSteps;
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

/** The least strain the other one can hope for. The more, the better. */
function findOutlook(stack: Stack, slot: number): number {
  const barrels = stack.barrels.map(
    (isThere, other) => isThere && other !== slot,
  );
  const strains = barrels.flatMap((isThere, other) =>
    isThere ? [foreseeStrain({ ...stack, barrels }, other)] : [],
  );
  return Math.min(1, ...strains);
}

/** The largest strain if somebody pulls out this barrel after some steps. */
function imagine(
  stack: Stack,
  slot: number,
  steps: number,
  position: number,
): number {
  let current = stack;
  const pulledAt = steps + wobblyStack.pullSteps;
  for (let step = 0; step < pulledAt; step++) current = settleStack(current);
  current = takeBarrel(current, slot, sideOf(position));
  let worst = 0;
  for (let step = 0; step < foresightSteps; step++) {
    worst = Math.max(worst, findStrain(current));
    if (worst >= 1) return worst;
    current = settleStack(current);
  }
  return worst;
}
