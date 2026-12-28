import { findDistance, type Place } from "../../../shared/minigames/circle.ts";
import {
  type Ball,
  createWreckingBallRules,
  findClearStep,
  findPlaceInLane,
  type Lane,
  laneHalfWidth,
  type Swing,
  swings,
} from "../../../shared/minigames/wrecking-ball.ts";
import {
  bodyRadius,
  hasFallen,
  idle,
  type Input,
  type Pawn,
} from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

const seed = 48;
/** So long before the ball, whoever is not dreaming runs. */
const reserve = 17;
/** So long before the ball, a shove leaves nobody the time to get out. */
const shoveSteps = 15;
/** A bit less than a shove reaches. */
const shoveRange = 1.5;

/** Gets its wages, then waits for too long, and then shoves somebody. */
export const wreckingBallDemo: Demo = {
  start(figureCount, own) {
    const rules = createWreckingBallRules({
      figureCount,
      random: createRandom(seed),
    });
    const { ball } = rules;
    const star = Math.max(0, own);
    const rival = (star + 1) % figureCount;
    const [first, second, third] = swings;
    if (!first || !second || !third) throw new Error("The ball never swings");
    const dreams = findClearStep(first);
    const strikes = findClearStep(second);

    function steerStar(pawns: readonly Pawn[], step: number): Input {
      const me = pawns[star] as Pawn;
      const target = pawns[rival] as Pawn;
      const shadow = ball.findShadow(step);
      if (!shadow) return idle;
      const { swing, lane } = shadow;
      if (swing === third) return ambush(me, target, shadow, step);
      const packet = findClosest(ball, me, swing);
      if (packet && !packet.taken) return walkTo(packet, me);
      // The second time, it has something else on its mind.
      return swing === second ? idle : leave(me, lane);
    }

    /** Waits behind the rival, who waits at the edge of the shadow. */
    function ambush(
      me: Pawn,
      target: Pawn,
      { swing, lane }: { swing: Swing; lane: Lane },
      step: number,
    ): Input {
      if (hasFallen(target)) return leave(me, lane);
      const left = ball.findArrival(swing, target) - step;
      if (findDistance(me, target) < shoveRange && left < shoveSteps) {
        return { ...walkTo(target, me), shove: true };
      }
      return walkTo(findStand(ball, lane, 1.4), me);
    }

    /** Everybody else gets out of the way, most of them with their wages. */
    function steerOther(me: Pawn, position: number, step: number): Input {
      const shadow = ball.findShadow(step);
      if (!shadow) return idle;
      const { swing, lane } = shadow;
      if (position === rival && swing === third) {
        return walkTo(findStand(ball, lane, 0.2), me);
      }
      const packet = findClosest(ball, me, swing);
      const left = ball.findArrival(swing, me) - step;
      const isAfterIt = packet && !packet.taken && position !== rival;
      if (isAfterIt && left > reserve) return walkTo(packet, me);
      return leave(me, lane);
    }

    return {
      rules,
      star,
      length: third.to,
      captions: [
        { from: 0, text: "Im Schatten landet gleich der Lohn." },
        { from: dreams, text: "Hol ihn, aber bleib da nicht stehen!" },
        { from: strikes, text: "Oder schubs jemanden vor die Birne." },
      ],
      steer: (pawns, step) =>
        pawns.map((pawn, position) => {
          if (hasFallen(pawn)) return idle;
          return position === star
            ? steerStar(pawns, step)
            : steerOther(pawn, position, step);
        }),
    };
  },
};

function findClosest(ball: Ball, me: Pawn, { number }: Swing) {
  return ball.details.packets
    .filter(({ swing }) => swing === number)
    .toSorted(
      (one, other) => findDistance(one, me) - findDistance(other, me),
    )[0];
}

/** Out of the shadow, on the side that is closer. */
function leave(me: Pawn, lane: Lane): Input {
  const { aside } = findPlaceInLane(me, lane);
  if (Math.abs(aside) > laneHalfWidth + 0.15) return idle;
  return walkTo(moveAside(me, lane, aside < 0 ? -2 : 2), me);
}

/** Next to the shadow in the middle of the roof, where there is more room. */
function findStand(ball: Ball, lane: Lane, distance: number): Place {
  const middle = {
    x: (lane.from.x + lane.to.x) / 2,
    z: (lane.from.z + lane.to.z) / 2,
  };
  const places = [-1, 1].map((side) =>
    moveAside(middle, lane, side * (laneHalfWidth + distance)),
  );
  const [roomiest = middle] = places.toSorted(
    (one, other) => Math.abs(one.z) - Math.abs(other.z),
  );
  const most = ball.halfDepth - bodyRadius;
  return { x: roomiest.x, z: Math.max(-most, Math.min(most, roomiest.z)) };
}

/** A place further to the side, as seen from the ball. */
function moveAside(place: Place, { from, to }: Lane, aside: number): Place {
  const length = findDistance(from, to);
  return {
    x: place.x + ((to.z - from.z) / length) * aside,
    z: place.z - ((to.x - from.x) / length) * aside,
  };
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
