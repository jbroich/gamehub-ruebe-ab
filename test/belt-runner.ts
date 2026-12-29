import type { Autopilot } from "../src/server/room.ts";
import {
  bodyRadius,
  hasFallen,
  idle,
  type Obstacle,
  stepsPerSecond,
} from "../src/shared/movement.ts";

export interface BeltedThing extends Obstacle {
  readonly id: number;
}

/** A belt along which everybody runs, and what comes towards them on it. */
export interface RunnersBelt {
  /** The axis along which the belt moves. Everybody runs towards its plus. */
  readonly along: "x" | "z";
  readonly halfWidth: number;
  readonly laneWidth: number;
  /** Everything that somebody has to reckon with, in the air or not. */
  readonly thingsAt: (step: number) => readonly BeltedThing[];
  /** Whether friends are no obstacles. */
  readonly letsPass?: boolean;
  /** How much faster than the belt it comes, in meters per second. */
  readonly rollingSpeedOf: (thing: BeltedThing, step: number) => number;
}

/** A person needs this long until they do something about what they see. */
const reactionSteps = 8;
/** The middle of a jump is right above the thing, if it starts so long before. */
const jumpAhead = 8;
/** As far ahead as somebody looks who also has to look at their feet. */
const sight = 5;
/** Nobody jumps over anything higher. */
const highestJump = 1.2;
/** Across the belt while running, in meters per second. A bit is for safety. */
const swerveSpeed = 3;
const tooExpensive = 100;

/**
 * Somebody who runs all the time, sees everything and never jumps too late.
 * They are no machine: they need a moment for every decision, know only what is
 * already there, and think in lanes.
 */
export function createCarefulRunner(
  position: number,
  belt: RunnersBelt,
): Autopilot {
  const { along, halfWidth, laneWidth, thingsAt, rollingSpeedOf } = belt;
  const across = along === "x" ? "z" : "x";
  const speedAlong = along === "x" ? "velocityX" : "velocityZ";
  const lengthOf = (thing: Obstacle) =>
    along === "x" ? thing.halfWidth : thing.halfDepth;
  const widthOf = (thing: Obstacle) =>
    along === "x" ? thing.halfDepth : thing.halfWidth;
  const laneCount = Math.round((2 * halfWidth) / laneWidth);
  const lanes = Array.from(
    { length: laneCount },
    (_, lane) => (lane + 0.5) * laneWidth - halfWidth,
  );
  const seenAt = new Map<number, number>();
  let goal: number | undefined;

  const isInWay = (thing: Obstacle, place: number, margin = 0) =>
    Math.abs(thing[across] - place) < widthOf(thing) + bodyRadius + margin;

  return (pawns, step) => {
    const me = pawns[position];
    if (!me || hasFallen(me)) return idle;
    const distanceTo = (thing: Obstacle) =>
      thing[along] - lengthOf(thing) - me[along] - bodyRadius;
    const secondsUntil = (thing: BeltedThing) =>
      Math.max(0, distanceTo(thing)) /
      Math.max(1.5, me[speedAlong] + rollingSpeedOf(thing, step));
    const near = thingsAt(step).filter(
      (thing) =>
        thing[along] + lengthOf(thing) > me[along] - bodyRadius &&
        distanceTo(thing) < sight,
    );
    for (const { id } of near) if (!seenAt.has(id)) seenAt.set(id, step);
    const noticed = near.filter(
      ({ id }) => step - (seenAt.get(id) ?? step) >= reactionSteps,
    );
    const mates = pawns.filter(
      (pawn) =>
        !belt.letsPass &&
        pawn !== me &&
        !hasFallen(pawn) &&
        Math.abs(pawn[along] - me[along]) < 2 * bodyRadius,
    );

    const costOf = (place: number) => {
      const way = Math.abs(place - me[across]);
      const seconds = way / swerveSpeed;
      const isBetween = (other: number) =>
        (other - me[across]) * (place - me[across]) > 0 &&
        Math.abs(other - me[across]) < way + bodyRadius;
      let cost = 0.8 * way;
      for (const thing of noticed) {
        const isHigh = thing.height > highestJump;
        if (isInWay(thing, place)) cost += isHigh ? tooExpensive : 1.5;
        // Nobody gets past in front of something that is already there.
        else if (
          !isInWay(thing, me[across]) &&
          isBetween(thing[across]) &&
          secondsUntil(thing) < seconds
        ) {
          cost += tooExpensive;
        }
      }
      for (const mate of mates) {
        if (way > 0.3 && isBetween(mate[across])) cost += 1.5;
      }
      return cost;
    };

    const ahead = noticed
      .filter((thing) => isInWay(thing, me[across], 0.05))
      .toSorted((one, other) => distanceTo(one) - distanceTo(other));
    const [next] = ahead;
    if (next) {
      const places = [me[across], ...lanes].map((place) => ({
        place,
        // Whoever has decided does not hesitate any more.
        cost: costOf(place) - (place === goal ? 0.6 : 0),
      }));
      const [best] = places.toSorted((one, other) => one.cost - other.cost);
      goal = best?.place;
    }
    const missing = (goal ?? me[across]) - me[across];
    const side = Math.abs(missing) < 0.12 ? 0 : Math.sign(missing);
    const isBlocked = mates.some(
      (mate) =>
        (mate[across] - me[across]) * side > 0 &&
        Math.abs(mate[across] - me[across]) < 2 * bodyRadius + 0.1,
    );
    const isUrgent = next !== undefined && next.height > highestJump;
    const jump =
      next !== undefined &&
      next.height < highestJump &&
      secondsUntil(next) * stepsPerSecond <= jumpAhead &&
      isInWay(next, me[across]);
    // Between a friend and a fridge, only falling back a little helps.
    const isFallingBack = isUrgent && side !== 0 && isBlocked;
    return { ...idle, [along]: isFallingBack ? 0 : 1, [across]: side, jump };
  };
}
