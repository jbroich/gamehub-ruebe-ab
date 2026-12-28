import { findDistance, type Place } from "../../../shared/minigames/circle.ts";
import {
  createPickleJarRules,
  findRidden,
  isLying,
  type Jar,
  type Slice,
} from "../../../shared/minigames/pickle-jar.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import type { Demo } from "../minigame.ts";

const seed = 150;
/** So soaked, a slice is no place to stay for whoever pays attention. */
const enough = 0.5;
/** Always the same ones, because the slices drift differently for the others. */
const star = 0;
const visitor = 1;
/** When somebody joins the star on its slice. */
const visits = 120;
/** A bit less than a shove reaches. */
const shoveRange = 1.5;

/** Leaves in time, throws somebody off, and then stays for too long. */
export const pickleJarDemo: Demo = {
  start(figureCount) {
    const rules = createPickleJarRules({
      figureCount,
      // The rules draw nothing but the seed of the jar.
      random: () => seed / 2 ** 31,
    });
    const { jar } = rules;
    let hasLeft = false;
    let hasShoved = false;
    let wasWet = false;
    /** Where everybody is on their way to. */
    const goals = new Map<number, number>();

    function steerStar(pawns: readonly Pawn[], step: number): Input {
      const me = pawns[star] as Pawn;
      const mine = findRidden(me, jar.slicesAt(step));
      const other = pawns[visitor] as Pawn;
      const isClose = findDistance(me, other) < shoveRange && other.y > 0;
      if (mine && hasLeft && !hasShoved && isClose && step > visits) {
        hasShoved = true;
        return { ...walkTo(other, me), shove: true };
      }
      if (mine && goals.get(star) === mine.index) hasLeft = true;
      if (me.isWet) wasWet = true;
      // After the shove, it only looks around, until it has learned its lesson.
      if (mine && hasLeft && !wasWet) return walkTo(mine, me);
      const isGoing = goals.has(star) && goals.get(star) !== mine?.index;
      if (mine && mine.soak < enough && !isGoing) return idle;
      return hop(jar, me, goals, star, step);
    }

    function steerOther(
      pawns: readonly Pawn[],
      position: number,
      step: number,
    ): Input {
      const me = pawns[position] as Pawn;
      const slices = jar.slicesAt(step);
      const mine = findRidden(me, slices);
      const host = findRidden(pawns[star] as Pawn, slices);
      if (position === visitor && step > visits && !hasShoved && host) {
        goals.set(position, host.index);
        if (mine?.index === host.index) return idle;
        return hop(jar, me, goals, position, step);
      }
      const isThere = mine && mine.soak < enough + 0.06 * position;
      if (!isThere) return hop(jar, me, goals, position, step);
      goals.delete(position);
      return idle;
    }

    return {
      rules,
      star,
      length: 330,
      captions: [
        { from: 0, text: "Jede Scheibe säuft unter dir ab." },
        { from: 80, text: "Spring rechtzeitig auf die nächste!" },
        { from: 160, text: "Schubs runter, wer sich dazustellt." },
        { from: 250, text: "Zu lang gewartet? Dann wirst du sauer." },
      ],
      steer: (pawns, step) =>
        pawns.map((_, position) =>
          position === star
            ? steerStar(pawns, step)
            : steerOther(pawns, position, step),
        ),
    };
  },
};

/** On the way to another slice, and with a jump over the vinegar. */
function hop(
  jar: Jar,
  me: Pawn,
  goals: Map<number, number>,
  position: number,
  step: number,
): Input {
  const slices = jar.slicesAt(step);
  const mine = findRidden(me, slices);
  const known = slices[goals.get(position) ?? -1];
  const isGood = known && !known.isUnder && known.index !== mine?.index;
  const goal = isGood ? known : findNext(slices, me, mine);
  if (!goal) return walkTo({ x: 0, z: 0 }, me);
  goals.set(position, goal.index);
  const walk = walkTo(goal, me);
  const gap = findDistance(goal, me) - goal.radius;
  const distance = findDistance(goal, me) || 1;
  const ahead = {
    x: me.x + (0.5 * (goal.x - me.x)) / distance,
    z: me.z + (0.5 * (goal.z - me.z)) / distance,
  };
  const isAtEdge = mine && findDistance(mine, ahead) > mine.radius;
  return { ...walk, jump: isAtEdge || (isLying(me) && gap < 0.9) };
}

/** The closest one, unless it is about to sink as well. */
function findNext(slices: readonly Slice[], me: Pawn, mine?: Slice) {
  const rate = (slice: Slice) => findDistance(slice, me) + 3 * slice.soak;
  return slices
    .filter(({ index, isUnder }) => !isUnder && index !== mine?.index)
    .toSorted((one, other) => rate(one) - rate(other))[0];
}

function walkTo(goal: Place, me: Pawn): Input {
  const direction = (missing: number) =>
    Math.abs(missing) < 0.2 ? 0 : Math.sign(missing);
  return {
    ...idle,
    x: direction(goal.x - me.x),
    z: direction(goal.z - me.z),
  };
}
