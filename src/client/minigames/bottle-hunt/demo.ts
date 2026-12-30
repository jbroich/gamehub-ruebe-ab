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
/** A bit less than a shove reaches. */
const shoveRange = 1.5;
/** So many bottles the star brings to a machine, */
const firstLoad = 5;
/** and with so many of the next tower, somebody else comes along. */
const secondLoad = 4;
const length = 10.5 * stepsPerSecond;
/** So long after it was shoved, the star has had enough. */
const patience = 24;

/** Collects, delivers, gets paid, is shoved, and shoves back. */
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
    let shovedAt = Infinity;
    let hasShovedBack = false;

    const steerStar = (me: Pawn, target: Pawn, step: number): Input => {
      if (me.staggerSteps > 0) shovedAt = Math.min(shovedAt, step);
      if (!hasShovedBack && step > shovedAt + patience) {
        hasShovedBack = findDistance(me, target) < shoveRange;
        return { ...walkTo(target, me), shove: hasShovedBack };
      }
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
      if (isHunting && !hasShovedBack) return idle;
      const [bottle] = sortByWay(bottles, me);
      return bottle ? walkTo(bottle, me) : idle;
    };

    const steerRival = (me: Pawn, target: Pawn): Input => {
      const isFollowing = hasDelivered && findDistance(me, target) > 2.6;
      if (!isHunting) return isFollowing ? walkTo(target, me) : idle;
      if (shovedAt < Infinity) return idle;
      const isClose = findDistance(me, target) < shoveRange;
      return { ...walkTo(target, me), shove: isClose };
    };

    return {
      rules,
      star,
      length,
      captions: [
        { from: 0, text: "Lauf einfach über die Flaschen." },
        { from: 55, text: "Bleib vor einem Automaten stehen." },
        { from: 115, text: "Erst hier zählen die Flaschen." },
        { from: 180, text: "Wer geschubst wird, verliert ein paar." },
      ],
      steer(pawns, step) {
        const [me, other] = [pawns[star], pawns[rival]] as [Pawn, Pawn];
        return pawns.map((_, position) => {
          if (position === star) return steerStar(me, other, step);
          return position === rival ? steerRival(other, me) : idle;
        });
      },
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
