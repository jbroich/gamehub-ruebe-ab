import { findDistance, type Place } from "../../../shared/minigames/circle.ts";
import {
  createLoadingRampRules,
  findPlatform,
  frontZ,
  loadingRamp,
  type Ramp,
} from "../../../shared/minigames/loading-ramp.ts";
import {
  hasFallen,
  idle,
  type Input,
  type Pawn,
} from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/** With this one, the first truck takes a platform out of the middle. */
const seed = 13;
/** So close to the front, a shove is enough. */
const edgeZ = frontZ - 0.6;
/** So far before a hole, everybody takes off. */
const jumpDistance = 0.4;

/** When which part of it begins. */
const leaves = loadingRamp.firstLeaveStep;
const blinks = leaves - loadingRamp.announcedSteps;
const jumps = leaves + 26;
const strikes = jumps + 62;
const length = strikes + 85;

/** Shoves somebody off, flees from a truck, jumps, and falls itself. */
export const loadingRampDemo: Demo = {
  start(figureCount, own) {
    const rules = createLoadingRampRules({
      figureCount,
      random: createRandom(seed),
    });
    const { ramp } = rules;
    const star = Math.max(0, own);
    const victim = star + 1 < figureCount ? star + 1 : star - 1;
    let hasStruck = false;
    let hasHit = false;

    /** Goes behind somebody at the edge and shoves them to the front. */
    function strike(me: Pawn, target: Pawn, step: number): Input {
      const behind = { x: target.x, z: target.z - 1.2 };
      const isBehind = findDistance(me, behind) < 0.35;
      if (!isBehind) return walkOver(ramp, me, behind, step);
      const isReady = target.z > edgeZ - 0.2 && target.staggerSteps === 0;
      return { ...idle, z: 1, shove: isReady && step % 3 === 0 };
    }

    function steerStar(pawns: readonly Pawn[], step: number): Input {
      const me = pawns[star] as Pawn;
      const target = pawns[victim] as Pawn;
      if (!hasStruck && step < blinks + 20) {
        hasStruck = hasFallen(target);
        return strike(me, target, step);
      }
      const { x: middle } = findFirst(ramp, step);
      // On one side of the hole first, and then to the other one.
      const side = Math.sign(me.x - middle) || 1;
      if (step < jumps) return walkOver(ramp, me, sideOf(middle, side), step);
      goal ??= sideOf(middle, -side);
      return walkOver(ramp, me, goal, step);
    }
    let goal: Place | undefined;

    function steerOther(
      pawns: readonly Pawn[],
      position: number,
      step: number,
    ): Input {
      const me = pawns[position] as Pawn;
      if (position === victim && !hasStruck) {
        return walkOver(ramp, me, { x: me.x, z: edgeZ }, step);
      }
      if (position === victim && step >= strikes && !hasHit) {
        const target = pawns[star] as Pawn;
        hasHit = hasFallen(target);
        return strike(me, target, step);
      }
      return idle;
    }

    return {
      rules,
      star,
      length,
      captions: [
        { from: 0, text: "Schubs die anderen von der Rampe." },
        { from: blinks, text: "Blinkt eine Platte? Nichts wie weg!" },
        { from: jumps, text: "Über Lücken kannst du springen." },
        { from: strikes, text: "Wer fällt, verliert das Rampenlicht." },
      ],
      steer: (pawns, step) =>
        pawns.map((pawn, position) => {
          if (hasFallen(pawn)) return idle;
          return position === star
            ? steerStar(pawns, step)
            : steerOther(pawns, position, step);
        }),
    };
  },
};

/** Where the first platform leaves. */
function findFirst(ramp: Ramp, step: number): Place {
  const haul = ramp.details.hauls.find((one) => one.step <= step + 90);
  return { x: ramp.findBayX(haul?.bay ?? 0), z: 0 };
}

function sideOf(x: number, side: number): Place {
  return { x: x + side * loadingRamp.bayWidth, z: edgeZ };
}

/** Walks to a place, and jumps wherever something is missing. */
function walkOver(ramp: Ramp, me: Pawn, goal: Place, step: number): Input {
  const direction = (missing: number) =>
    Math.abs(missing) < 0.15 ? 0 : Math.sign(missing);
  const x = direction(goal.x - me.x);
  const next = { x: me.x + x * jumpDistance, z: me.z };
  const jump = x !== 0 && !findPlatform(next, ramp.platformsAt(step));
  return { ...idle, x, z: direction(goal.z - me.z), jump };
}
