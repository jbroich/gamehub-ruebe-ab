import {
  type BottleHuntDetails,
  createBottleHuntRules,
  findLoad,
  findMachines,
} from "../../../shared/minigames/bottle-hunt.ts";
import { findDistance, type Place } from "../../../shared/minigames/circle.ts";
import {
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

const seed = 7;
/** So many bottles the star brings to a machine, */
const firstLoad = 5;
/** and with so many of the next tower, somebody else comes along. */
const secondLoad = 4;
const length = 9.5 * stepsPerSecond;

/** Collects, delivers, gets paid, and then meets somebody. */
export const bottleHuntDemo: Demo = {
  start(figureCount, own) {
    const rules = createBottleHuntRules({
      figureCount,
      random: createRandom(seed),
    });
    const star = Math.max(0, own);
    const rival = (star + 1) % figureCount;
    const machines = findMachines(figureCount);
    let isBringing = false;
    let hasDelivered = false;
    let isHunting = false;

    const steerStar = (me: Pawn): Input => {
      const { bottles } = rules.details as BottleHuntDetails;
      const load = findLoad(me);
      if (!hasDelivered && load >= firstLoad) isBringing = true;
      if (isBringing && load === 0) {
        isBringing = false;
        hasDelivered = true;
      }
      if (hasDelivered && load >= secondLoad) isHunting = true;
      const [counter] = sortByWay(
        machines.map((machine) => machine.counter),
        me,
      );
      if (isBringing && counter) return walkTo(counter, me, 0.5);
      // Whoever stands still for a moment is easier to shove.
      if (isHunting) return idle;
      const [bottle] = sortByWay(bottles, me);
      return bottle ? walkTo(bottle, me) : idle;
    };

    const steerRival = (me: Pawn, target: Pawn): Input => {
      const isFollowing = hasDelivered && findDistance(me, target) > 2.6;
      if (!isHunting) return isFollowing ? walkTo(target, me) : idle;
      const isClose = findDistance(me, target) < 1.5;
      return { ...walkTo(target, me), shove: isClose };
    };

    return {
      rules,
      star,
      length,
      captions: [
        { from: 0, text: "Lauf einfach über die Flaschen." },
        { from: 55, text: "Bleib vor einem Automaten stehen." },
        { from: 115, text: "Fertig? Dann rollt das Geld." },
        { from: 180, text: "Nach einem Schubs liegen ein paar da." },
      ],
      steer: (pawns) =>
        pawns.map((pawn, position) => {
          if (position === star) return steerStar(pawn);
          if (position !== rival) return idle;
          return steerRival(pawn, pawns[star] as Pawn);
        }),
    };
  },
};

function sortByWay<Goal extends Place>(goals: readonly Goal[], me: Pawn) {
  return goals.toSorted(
    (one, other) => findDistance(one, me) - findDistance(other, me),
  );
}

function walkTo(goal: Place, me: Pawn, tolerance = 0.2): Input {
  const direction = (missing: number) =>
    Math.abs(missing) < tolerance ? 0 : Math.sign(missing);
  return {
    ...idle,
    x: direction(goal.x - me.x),
    z: direction(goal.z - me.z),
  };
}
