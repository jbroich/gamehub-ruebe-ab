import { findDistance, type Place } from "../../../shared/minigames/circle.ts";
import {
  countPotatoes,
  createHotPotatoRules,
  findPotatoOf,
  hotPotato,
  type HotPotatoDetails,
} from "../../../shared/minigames/hot-potato.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import type { Random } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/** A bit less than a shove reaches. */
const shoveRange = 1.5;
/** So close, whoever does not have it gets nervous. */
const nervous = 3.4;
/** So long, whoever has it only looks at it, or nobody sees what is going on. */
const stareSteps = 22;

/** Gets it, hands it on, and sees what would have happened otherwise. */
export const hotPotatoDemo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    const rules = createHotPotatoRules({
      figureCount,
      random: loadDice(figureCount, star),
    });
    const landing = hotPotato.firstStep + hotPotato.flySteps;
    const details = () => rules.details as HotPotatoDetails;

    function steerStar(pawns: readonly Pawn[], step: number): Input {
      const me = pawns[star] as Pawn;
      if (!findPotatoOf(details(), star, step)) {
        return avoid(me, findHunters(pawns, step));
      }
      if (step < landing + stareSteps) return idle;
      const target = findClosest(pawns, star, step);
      if (!target) return idle;
      const isClose = findDistance(me, target) < shoveRange;
      return { ...walkTo(target, me), shove: isClose };
    }

    /** Never quite gets anybody, so that it bursts in their hands. */
    function steerUnlucky(
      pawns: readonly Pawn[],
      position: number,
      step: number,
    ): Input {
      const me = pawns[position] as Pawn;
      const target = findClosest(pawns, position, step);
      if (!target) return idle;
      const distance = findDistance(me, target);
      if (distance < 1.7) return walkTo(target, me, -1);
      return distance < 2.3 ? idle : walkTo(target, me);
    }

    function findHunters(pawns: readonly Pawn[], step: number): Pawn[] {
      return pawns.filter((_, at) => findPotatoOf(details(), at, step));
    }

    function findClosest(
      pawns: readonly Pawn[],
      position: number,
      step: number,
    ): Pawn | undefined {
      const me = pawns[position] as Pawn;
      return pawns
        .filter(
          (_, at) => at !== position && !findPotatoOf(details(), at, step),
        )
        .toSorted(
          (one, other) => findDistance(one, me) - findDistance(other, me),
        )[0];
    }

    return {
      rules,
      star,
      length: 312,
      captions: [
        { from: 0, text: "Das Feuer spuckt eine Knolle aus." },
        { from: landing, text: "Heiß! Schnell jemandem andrehen." },
        { from: 108, text: "Weg ist sie. Jetzt Abstand halten!" },
        { from: 216, text: "PLATSCH! Das macht 50 Grad extra." },
      ],
      steer: (pawns, step) =>
        pawns.map((pawn, position) => {
          if (pawn.staggerSteps > 0) return idle;
          if (position === star) return steerStar(pawns, step);
          if (findPotatoOf(details(), position, step)) {
            return steerUnlucky(pawns, position, step);
          }
          // Nobody runs before the star has understood what it has there.
          if (step < landing + stareSteps + 14) return idle;
          return avoid(pawn, findHunters(pawns, step));
        }),
    };
  },
};

/**
 * The first potato goes to the star and bursts soon. The rules draw how long each
 * of them burns first, and then who comes first.
 */
function loadDice(figureCount: number, star: number): Random {
  const burnCount = hotPotato.batchCount * countPotatoes(figureCount);
  let drawn = 0;
  return () => {
    const position = drawn++ - burnCount;
    if (position < 0) return 0.08;
    return position === star ? 0 : 0.5 + position / 100;
  };
}

function avoid(me: Pawn, hunters: readonly Pawn[]): Input {
  const [closest] = hunters.toSorted(
    (one, other) => findDistance(one, me) - findDistance(other, me),
  );
  if (!closest || findDistance(closest, me) > nervous) return idle;
  // Around the yard, and not into the next corner.
  const away = { x: me.x - closest.x, z: me.z - closest.z };
  const goal = {
    x: me.x + away.x - 0.35 * me.x,
    z: me.z + away.z - 0.6 * me.z,
  };
  return walkTo(goal, me);
}

/** @param side With -1, away from there. */
function walkTo(goal: Place, me: Pawn, side = 1): Input {
  const [x, z] = [side * (goal.x - me.x), side * (goal.z - me.z)];
  const length = Math.hypot(x, z);
  const direction = (missing: number) =>
    Math.abs(missing) < Math.max(0.2, 0.38 * length) ? 0 : Math.sign(missing);
  return { ...idle, x: direction(x), z: direction(z) };
}
