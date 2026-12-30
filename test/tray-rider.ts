import type { Autopilot } from "../src/server/room.ts";
import { findSide } from "../src/shared/minigames/tray-pilot.ts";
import type { TrayRun } from "../src/shared/minigames/tray-ride.ts";
import { idle, type Pawn } from "../src/shared/movement.ts";
import type { Random } from "../src/shared/random.ts";

/** What somebody can do who plays for the third time. */
export interface Habits {
  /** In steps, from seeing something to the finger on the key. */
  readonly reaction: number;
  /** How far they misjudge where they will get, in meters. */
  readonly error: number;
  /** How often they do not see something, or press the wrong key first. */
  readonly forgets: number;
  readonly errs: number;
  /** Per step in which somebody is next to them. */
  readonly rams: number;
  /** Per step in which they rise after a jump. */
  readonly dares: number;
}

export const thirdTime: Habits = {
  reaction: 7,
  error: 0.45,
  forgets: 0.06,
  errs: 0.08,
  rams: 0.012,
  dares: 0.1,
};

/**
 * Plays like somebody at the keyboard, to find out whether they have a chance:
 * sees everything a quarter of a second late, does not know how far that is, holds
 * a key for a while, and presses the wrong one now and then.
 */
export function createPerson(
  run: TrayRun,
  position: number,
  random: Random,
  habits: Habits = thirdTime,
): Autopilot {
  const memory: (readonly Pawn[])[] = [];
  const errors = new Map<number, number | undefined>();
  let side = 0;
  let decidesAt = 0;
  let wrongUntil = 0;
  let ramsUntil = 0;

  function errorFor(row: number): number | undefined {
    if (!errors.has(row)) {
      const isForgotten = random() < habits.forgets;
      const error = 2 * habits.error * (random() + random() - 1);
      errors.set(row, isForgotten ? undefined : error);
    }
    return errors.get(row);
  }

  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > habits.reaction) memory.shift();
    const me = memory[0]?.[position];
    if (!me) return idle;
    if (step >= decidesAt) {
      // Nobody presses for a shorter time than this.
      decidesAt = step + 5 + Math.floor(random() * 3);
      // They only guess where they are by now, and guess too short.
      const late = 0.75 * Math.min(step, habits.reaction);
      side = findSide(run, me, step, { sight: 13.5, late, errorFor });
      if (side !== 0 && random() < habits.errs) wrongUntil = step + 6;
    }
    const isBeside = memory[0]?.some(
      (other, index) =>
        index !== position &&
        Math.abs(other.x - me.x) < 2.2 &&
        Math.abs(other.z - me.z) < 1,
    );
    if (isBeside && random() < habits.rams) ramsUntil = step + 3;
    const now = pawns[position];
    const isRising = (now?.velocityY ?? 0) > 0;
    if (isRising && random() < habits.dares) ramsUntil = step + 1;
    return {
      ...idle,
      x: step < wrongUntil ? -side : side,
      jump: step < ramsUntil,
    };
  };
}
