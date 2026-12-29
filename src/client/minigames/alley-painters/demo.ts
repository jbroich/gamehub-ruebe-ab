import { findDistance, type Place } from "../../../shared/minigames/circle.ts";
import {
  createAlleyPaintersRules,
  createAlleyPawns,
  findAlley,
  findEmptySteps,
  findSmear,
} from "../../../shared/minigames/alley-painters.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import type { Demo } from "../minigame.ts";

/** Until then, everybody only walks around, so that one sees what that does. */
const calmUntil = 3.4 * stepsPerSecond;
/** And from then on, somebody pays the star back. */
const revengeFrom = 7.2 * stepsPerSecond;
/** A bit less than a shove reaches. */
const shoveRange = 1.5;

/** Paints, empties its bucket over somebody, and gets one over itself. */
export const alleyPaintersDemo: Demo = {
  start(figureCount, own) {
    const rules = createAlleyPaintersRules({ figureCount });
    const star = Math.max(0, own);
    const rival = (star + 1) % figureCount;
    const { halfWidth, halfDepth } = findAlley(figureCount);
    const limit = { x: halfWidth - bodyRadius, z: halfDepth - bodyRadius };
    const homes = createAlleyPawns(figureCount);
    /** Which corner of their own piece of the alley everybody goes to. */
    const corners = homes.map(() => 0);
    let isHit = false;
    let isPaidBack = false;

    /** Around in a small square that gets a bit larger with every turn. */
    function paint(me: Pawn, position: number): Input {
      const home = homes[position] ?? me;
      const corner = corners[position] ?? 0;
      const size = 0.7 + 0.12 * corner;
      const goal = {
        x: home.x + ([1, 1, -1, -1][corner % 4] ?? 0) * size,
        z: home.z + ([-1, 1, 1, -1][corner % 4] ?? 0) * size,
      };
      const inside = {
        x: Math.max(-limit.x, Math.min(limit.x, goal.x)),
        z: Math.max(-limit.z, Math.min(limit.z, goal.z)),
      };
      if (findDistance(me, inside) < 0.35) corners[position] = corner + 1;
      return walkTo(inside, me);
    }

    function chase(me: Pawn, target: Pawn): Input {
      const isReady = findEmptySteps(me) === 0 && me.staggerSteps === 0;
      const isClose = findDistance(me, target) < shoveRange;
      return { ...walkTo(target, me), shove: isReady && isClose };
    }

    return {
      rules,
      star,
      length: 11.5 * stepsPerSecond,
      captions: [
        { from: 0, text: "Dein Eimer tropft. Lauf alles voll!" },
        { from: calmUntil, text: "Kipp ihn jemandem über den Kopf." },
        {
          from: 5.4 * stepsPerSecond,
          text: "Wer nass ist, malt kurz für dich.",
        },
        {
          from: 8.6 * stepsPerSecond,
          text: "Am Ende zählt die größte Fläche.",
        },
      ],
      steer(pawns, step) {
        const [me, target] = [pawns[star], pawns[rival]];
        isHit ||= findSmear(target)?.by === star;
        isPaidBack ||= findSmear(me)?.by === rival;
        return pawns.map((pawn, position) => {
          if (!me || !target) return idle;
          if (position === star && step > calmUntil && !isHit) {
            return chase(pawn, target);
          }
          if (position === rival && step > revengeFrom && !isPaidBack) {
            return chase(pawn, me);
          }
          return paint(pawn, position);
        });
      },
    };
  },
};

function walkTo(goal: Place, me: Pawn): Input {
  const direction = (missing: number) =>
    Math.abs(missing) < 0.2 ? 0 : Math.sign(missing);
  return {
    ...idle,
    x: direction(goal.x - me.x),
    z: direction(goal.z - me.z),
  };
}
