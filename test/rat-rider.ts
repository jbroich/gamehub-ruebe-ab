import type { Autopilot } from "../src/server/room.ts";
import type { Food, Rubbish } from "../src/shared/minigames/backyard.ts";
import {
  ratBody,
  ratRace,
  readRat,
  type Yard,
} from "../src/shared/minigames/rat-race.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import type { Random } from "../src/shared/random.ts";

/** What somebody can do who plays for the third time. */
export interface Habits {
  /** In steps, from seeing something to the finger on the key. */
  readonly reaction: readonly [least: number, most: number];
  /** The usual mistake when timing a jump, in steps. */
  readonly jumpError: number;
  /** How often they forget to jump, press the wrong key, or bite, per chance. */
  readonly forgets: number;
  readonly errs: number;
  /** Per step in which somebody is next to them. */
  readonly bites: number;
}

export const thirdTime: Habits = {
  reaction: [10, 13],
  jumpError: 2.6,
  forgets: 0.05,
  errs: 0.08,
  bites: 0.01,
};

/**
 * Plays like somebody at the keyboard, to find out whether they have a chance:
 * sees everything a third of a second late, only looks at the closest row, taps
 * the keys instead of holding them for the right time, and misses.
 */
export function createPerson(
  yard: Yard,
  position: number,
  random: Random,
  habits: Habits = thirdTime,
): Autopilot {
  const memory: { pawns: readonly Pawn[]; step: number }[] = [];
  let row = -1;
  let taps: { step: number; side: number }[] = [];
  let hasForgotten = false;
  let error = 0;

  const drawBell = () =>
    Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

  return (pawns, step): Input => {
    const [least, most] = habits.reaction;
    memory.push({ pawns, step });
    if (memory.length > most) memory.shift();
    const seen = memory[Math.max(0, memory.length - least)] ?? memory[0];
    const [me, now] = [seen?.pawns[position], pawns[position]];
    if (!me || !now || !seen) return idle;
    // Everybody knows how fast they run, and where their own finger sent them.
    const x = me.x + (me.velocityX * (step - seen.step)) / 30;
    const { lane } = readRat(now);
    const isAhead = (thing: Rubbish | Food) => thing.x > x + 0.3;
    const rubbish = yard.findRest(yard.rubbish, seen.pawns, step);
    const [next] = rubbish.filter(isAhead);
    if (next && next.x !== row && next.x - x < 9) {
      row = next.x;
      error = habits.jumpError * drawBell();
      hasForgotten = random() < habits.forgets;
      const goal = chooseLane(yard, lane, x, rubbish, row, seen.pawns, step);
      const side = random() < habits.errs ? lane - goal || 1 : goal - lane;
      const startsAt = step + Math.floor(random() * 5);
      taps = Array.from({ length: Math.abs(side) }, (_, tap) => ({
        step: startsAt + tap * 6,
        side: Math.sign(side),
      }));
      if (side * (goal - lane) <= 0 && side !== 0) {
        // They notice it, but not at once.
        const back = Math.min(3, Math.abs(goal - lane) + Math.abs(side));
        for (let tap = 0; tap < back; tap++) {
          taps.push({
            step: startsAt + least + tap * 6,
            side: -Math.sign(side),
          });
        }
      }
    }
    const tap = taps.find((one) => step >= one.step && step < one.step + 3);
    const low = rubbish.find(
      (thing) =>
        isAhead(thing) &&
        thing.kind !== "BIN" &&
        thing.lane === lane &&
        thing.x < x + 6,
    );
    const steps = low
      ? ((low.x - low.halfWidth - x - ratBody.chest) * 30) /
        Math.max(3, me.velocityX)
      : Infinity;
    const isNextToSomebody = seen.pawns.some(
      (other, index) =>
        index !== position &&
        Math.hypot(other.x - me.x, other.z - me.z) < ratRace.bite.reach,
    );
    return {
      x: 0,
      z: tap?.side ?? 0,
      jump: !hasForgotten && steps < 5.5 + error && steps > -4,
      shove: isNextToSomebody && random() < habits.bites,
    };
  };
}

/** The closest lane without anything, with a bit of love for cheese. */
function chooseLane(
  yard: Yard,
  own: number,
  x: number,
  rubbish: readonly Rubbish[],
  row: number,
  pawns: readonly Pawn[],
  step: number,
): number {
  const food = yard
    .findRest(yard.food, pawns, step)
    .filter((meal) => meal.x > x + 2 && meal.x < row + 6);
  const costOf = (lane: number) => {
    const kind = rubbish.find(
      (one) => one.x === row && one.lane === lane,
    )?.kind;
    const price = kind === "BIN" ? 20 : kind ? 1.4 : 0;
    const meal = food.some((one) => one.lane === lane) ? 0.8 : 0;
    return Math.abs(lane - own) + price - meal;
  };
  const lanes = Array.from({ length: yard.laneCount }, (_, lane) => lane);
  return lanes.reduce((best, lane) =>
    costOf(lane) < costOf(best) ? lane : best,
  );
}
