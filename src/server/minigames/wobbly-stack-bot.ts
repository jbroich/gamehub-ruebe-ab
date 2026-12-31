import {
  foresee,
  judgePull,
  layerOf,
  listSafeSlots,
  takeBarrel,
} from "../../shared/minigames/barrel-stack.ts";
import {
  countKeys,
  findTurnSteps,
  handOf,
  isHopeless,
  type Course,
  type Situation,
} from "../../shared/minigames/wobbly-stack.ts";
import { idle, type Input } from "../../shared/movement.ts";
import { drawFrom, drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How many pulls after its own one it can think through. */
  foresight: number;
  /** How often it notices what a pull would lead to. */
  attention: number;
  /** How often it grabs a red one, although others hold. */
  clumsiness: number;
  /** How long it looks at the stack before it does anything. */
  thinking: readonly [shortest: number, longest: number];
  /** From one key to the next one. */
  pressing: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    foresight: 0,
    attention: 0.5,
    clumsiness: 0.06,
    thinking: [20, 48],
    pressing: 10,
  },
  AVERAGE: {
    foresight: 1,
    attention: 0.65,
    clumsiness: 0.02,
    thinking: [18, 44],
    pressing: 8,
  },
  STRONG: {
    foresight: 2,
    attention: 0.7,
    clumsiness: 0,
    thinking: [18, 40],
    pressing: 7,
  },
};

/** Before time is up, it pulls whatever it has. */
const spareSteps = 6;

/** Plays Wackelstapel with nothing but the keys a player has. */
export function createWobblyStackBot(
  course: Course,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { foresight, attention, clumsiness, thinking, pressing } =
    weaknesses[strength];
  let turnBegan = -1;
  let goal = 0;
  let nextPressAt = 0;

  function chooseGoal({ barrels }: Situation, slot: number): number {
    const all = [...barrels.keys()].filter((other) => barrels[other]);
    const isBad = isHopeless({ barrels }) || random() < clumsiness;
    if (isBad) {
      const bad = all.filter((other) => judgePull(barrels, other) === "FALLS");
      if (bad.length > 0) return drawFrom(random, bad);
    }
    const judged = listSafeSlots(barrels).map((other) => ({
      slot: other,
      // What is bad for the other one is good.
      worth:
        random() < attention
          ? -foresee(takeBarrel(barrels, other), foresight)
          : 0,
    }));
    const most = Math.max(...judged.map(({ worth }) => worth));
    const best = judged
      .filter(({ worth }) => worth === most)
      .map((one) => one.slot);
    // Out of several, it likes to take one that is close.
    const [one, other] = [drawFrom(random, best), drawFrom(random, best)];
    return countKeys(slot, one) <= countKeys(slot, other) ? one : other;
  }

  return (pawns, step) => {
    const situation = course.at(step - 1);
    const { phase, turn, since } = situation;
    const pawn = pawns[position];
    if (!pawn || phase !== "CHOOSING" || turn !== position) return idle;
    const { slot } = handOf(pawn, position);
    if (since !== turnBegan) {
      turnBegan = since;
      goal = chooseGoal(situation, slot);
      nextPressAt = step + drawInteger(random, ...thinking);
    }
    const isLate = step - since > findTurnSteps(situation) - spareSteps;
    if (isLate) return { ...idle, jump: true };
    if (step < nextPressAt) return idle;
    nextPressAt = step + pressing;
    return slot === goal ? { ...idle, jump: true } : pointTowards(slot, goal);
  };
}

function pointTowards(from: number, to: number): Input {
  const rows = layerOf(to) - layerOf(from);
  // Up is away from the camera, as in every other game.
  if (rows !== 0) return { ...idle, z: -Math.sign(rows) };
  return { ...idle, x: Math.sign(to - from) };
}
