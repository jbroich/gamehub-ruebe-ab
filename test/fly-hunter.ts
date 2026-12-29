import type { Autopilot } from "../src/server/room.ts";
import {
  type Insect,
  insects,
  isSitting,
} from "../src/shared/minigames/cake-guests.ts";
import {
  type Cake,
  findWay,
  flySwatter,
  readSwatter,
} from "../src/shared/minigames/fly-swatter.ts";
import { idle, type Input } from "../src/shared/movement.ts";
import type { Random } from "../src/shared/random.ts";

/** What somebody can do who plays for the third time. */
export interface Habits {
  /** In steps, from seeing something to the finger on the key. */
  readonly reaction: number;
  /** How often they press the wrong key, per decision. */
  readonly errs: number;
  /** How often they do not see the wasp next to a fly. */
  readonly overlooks: number;
  /** How far from the middle they still think that it is enough, in meters. */
  readonly trust: number;
}

export const thirdTime: Habits = {
  reaction: 10,
  errs: 0.06,
  overlooks: 0.15,
  trust: 0.62,
};

/** So many steps, a page shows the insects in the past. */
const delay = 5;

/**
 * Plays like somebody at the keyboard, to find out whether they have a chance:
 * goes for whatever is closest, sees insects late, holds a key for at least a
 * tenth of a second, and presses the wrong one now and then.
 */
export function createPerson(
  cake: Cake,
  position: number,
  random: Random,
  habits: Habits = thirdTime,
): Autopilot {
  const memory: (readonly Insect[])[] = [];
  let goal: Insect | undefined;
  let keys: Pick<Input, "x" | "z"> = { x: 0, z: 0 };
  let decidesAt = 0;
  let strikesAt = Infinity;
  let gaveUpAt = 0;

  return (pawns, step): Input => {
    memory.push(cake.details.insects);
    if (memory.length > habits.reaction) memory.shift();
    const seenStep = Math.max(0, step - delay);
    const input = { ...idle, seenStep };
    const me = pawns[position];
    if (!me) return input;
    const { strike, swollen, cream } = readSwatter(me);
    if (strike > 0) {
      goal = undefined;
      strikesAt = Infinity;
      return input;
    }
    if (step >= strikesAt) {
      strikesAt = Infinity;
      return { ...input, jump: true };
    }
    const known = (memory[0] ?? []).filter((insect) =>
      isSitting(insect, step - memory.length),
    );
    const isGone = !known.some(({ id }) => id === goal?.id);
    if (!goal || isGone || step > gaveUpAt) {
      const wasps = known.filter(({ kind }) => kind === "WASP");
      const doesLook = random() >= habits.overlooks;
      const priceOf = (insect: Insect) =>
        findWay(me, insect) - 0.8 * insects[insect.kind].points;
      [goal] = known
        .filter((insect) => insect.kind !== "WASP")
        .filter(
          (insect) =>
            !doesLook || wasps.every((wasp) => findWay(wasp, insect) > 1.3),
        )
        .toSorted((one, other) => priceOf(one) - priceOf(other));
      gaveUpAt = step + 80;
    }
    if (!goal) return { ...input, ...keys };
    const way = findWay(me, goal);
    const isAble = swollen === 0 && cream === 0;
    if (isAble && strikesAt === Infinity && way < habits.trust) {
      // They saw it coming, so it does not take the whole reaction.
      strikesAt = step + 2 + Math.floor(random() * 4);
    }
    if (step >= decidesAt) {
      decidesAt = step + 3 + Math.floor(random() * 3);
      const press = (missing: number, speed: number) => {
        const left = missing - 0.1 * speed;
        return Math.abs(left) > 0.3 ? Math.sign(left) : 0;
      };
      keys = {
        x: press(goal.x - me.x, me.velocityX),
        z: press(goal.z - me.z, me.velocityZ),
      };
      if (random() < habits.errs) keys = { x: -keys.x, z: keys.z };
    }
    // Close to it, they tap.
    const isTapping = way < flySwatter.alarm.reach && step % 6 > 3;
    return isTapping ? input : { ...input, ...keys };
  };
}
