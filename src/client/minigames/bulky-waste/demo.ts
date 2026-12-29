import {
  bulkyWaste,
  type BulkyWasteDetails,
  createBulkyWasteRules,
  type Drop,
  findFlatSteps,
  findRadius,
  findYard,
  isInOnePiece,
  isJunk,
} from "../../../shared/minigames/bulky-waste.ts";
import { findDistance, type Place } from "../../../shared/minigames/circle.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/** By the number of figures. With these, everything happens in time. */
const seeds: Readonly<Record<number, number>> = {
  2: 485,
  3: 3400,
  4: 3287,
  5: 873,
  6: 1054,
};
/** From then on, the star looks for something else than loot. */
const dreamsFrom = 5 * stepsPerSecond;
const angryFrom = 8.6 * stepsPerSecond;
/** So long before junk lands, whoever is not dreaming gets away. */
const reserve = 24;
/** A bit less than a shove reaches. */
const shoveRange = 1.5;

/** Catches something, dreams below something else, and then shoves somebody. */
export const bulkyWasteDemo: Demo = {
  start(figureCount, own) {
    return rehearse(figureCount, own, seeds[figureCount] ?? 1);
  },
};

function rehearse(figureCount: number, own: number, seed: number) {
  const rules = createBulkyWasteRules({
    figureCount,
    random: createRandom(seed),
  });
  const star = Math.max(0, own);
  const rival = (star + 1) % figureCount;
  let wasHit = false;
  let hasShoved = false;

  function steerStar(pawns: readonly Pawn[], step: number): Input {
    const [me, target] = [pawns[star] as Pawn, pawns[rival] as Pawn];
    const { details } = rules;
    wasHit ||= findFlatSteps(me) > 0;
    if (!wasHit && step > dreamsFrom) {
      const junk = details.drops.find(
        ({ kind, landsAt }) => isJunk(kind) && landsAt > step,
      );
      return junk ? walkTo(junk, me, 0.4) : idle;
    }
    if (step > angryFrom && !hasShoved) {
      const isClose = findDistance(me, target) < shoveRange;
      hasShoved = isClose && me.shoveCoolDownSteps === 0;
      return { ...walkTo(target, me), shove: isClose };
    }
    return collect(details, me, step);
  }

  return {
    rules,
    star,
    length: 12.4 * stepsPerSecond,
    captions: [
      { from: 0, text: "Stern am Boden? Da kommt was Gutes!" },
      { from: 4.4 * stepsPerSecond, text: "Kreuz am Boden? Nichts wie weg!" },
      {
        from: 7 * stepsPerSecond,
        text: "Getroffen! Die Beute gehört jetzt allen.",
      },
      { from: angryFrom, text: "Schubs andere weg. Oder gleich drunter." },
    ],
    steer: (pawns: readonly Pawn[], step: number): Input[] =>
      pawns.map((pawn, position) =>
        position === star
          ? steerStar(pawns, step)
          : collect(rules.details, pawn, step, position),
      ),
  };
}

/** Gets away from junk, and otherwise goes to the closest good thing. */
function collect(
  { drops, loose, figureCount }: BulkyWasteDetails,
  me: Pawn,
  step: number,
  number = 0,
): Input {
  const danger = drops.find((drop) => {
    const { kind, landsAt } = drop;
    if (!isJunk(kind) || landsAt < step) return false;
    const reach = findRadius(kind, figureCount) + bulkyWaste.touch + 0.15;
    return landsAt - step < reserve && findDistance(drop, me) < reach;
  });
  if (danger) return leave(danger, me, figureCount);
  const goals: readonly Place[] = [
    ...drops.filter(
      (drop) => !isJunk(drop.kind) && !drop.taken && isInOnePiece(drop, step),
    ),
    ...loose,
  ];
  // Not all of them run after the same thing.
  const [first, second] = goals.toSorted(
    (one, other) => findDistance(one, me) - findDistance(other, me),
  );
  const goal = number % 2 === 1 ? (second ?? first) : first;
  if (goal) return walkTo(goal, me);
  // From one foot to the other.
  return Math.floor(step / 20 + number) % 3 === 0
    ? { ...idle, x: number % 2 ? 1 : -1 }
    : idle;
}

function leave(drop: Drop, me: Pawn, figureCount: number): Input {
  const { halfWidth, halfDepth } = findYard(figureCount);
  const exits = [-1, 0, 1].flatMap((x) =>
    [-1, 0, 1].map((z) => ({ x: me.x + 2 * x, z: me.z + 2 * z })),
  );
  const rate = ({ x, z }: Place) => {
    const isInside =
      Math.abs(x) < halfWidth - bodyRadius &&
      Math.abs(z) < halfDepth - bodyRadius;
    return findDistance(drop, { x, z }) - (isInside ? 0 : 5);
  };
  const best = exits.reduce((one, other) =>
    rate(other) > rate(one) ? other : one,
  );
  return walkTo(best, me);
}

function walkTo(goal: Place, me: Pawn, reach = 0.2): Input {
  const direction = (missing: number) =>
    Math.abs(missing) < reach ? 0 : Math.sign(missing);
  return {
    ...idle,
    x: direction(goal.x - me.x),
    z: direction(goal.z - me.z),
  };
}
