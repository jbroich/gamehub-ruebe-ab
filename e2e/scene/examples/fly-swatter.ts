import { isSitting } from "../../../src/shared/minigames/cake-guests.ts";
import {
  type Cake,
  findStands,
  findWay,
  readSwatter,
} from "../../../src/shared/minigames/fly-swatter.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

export const flySwatter: Example = {
  referenceStep: 335,
  seed: 5,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Everybody goes for whatever is closest to them, even if it has a sting. */
  steer(rules) {
    const { cake } = rules as typeof rules & { cake: Cake };
    const stands = findStands(rules.pawns.length);
    return (pawns, step) =>
      pawns.map((pawn, position) => {
        const { strike, swollen, cream } = readSwatter(pawn);
        const stand = stands[position];
        if (strike > 0 || !stand) return idle;
        const garden = { x: 0.6 * stand.x, z: 0.55 * stand.z };
        const [goal] = cake.details.insects
          .filter((one) => isSitting(one, step))
          .filter(({ kind, id }) => kind !== "WASP" || id % 3 === position % 3)
          .toSorted(
            (one, other) => findWay(garden, one) - findWay(garden, other),
          );
        if (!goal) return idle;
        const isThere = findWay(pawn, goal) < 0.5;
        const isHasty = (step + position * 31) % 140 === 0;
        const isAble = swollen === 0 && cream === 0;
        if (isAble && (isThere || isHasty)) return { ...idle, jump: true };
        if (step % 6 > 2 && findWay(pawn, goal) < 1.5) return idle;
        const press = (way: number) =>
          Math.abs(way) > 0.2 ? Math.sign(way) : 0;
        return {
          ...idle,
          x: press(goal.x - pawn.x - 0.1 * pawn.velocityX),
          z: press(goal.z - pawn.z - 0.1 * pawn.velocityZ),
        };
      });
  },
};
