import {
  countPresses,
  findHoles,
  findPressBelow,
  findWayToHole,
  type JuicePressDetails,
  juicePress as rules,
  readPress,
} from "../../../src/shared/minigames/juice-press.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** In which plates everybody runs too late. The first one never does. */
const lazyFrom = [Infinity, 1, 2, 1];

export const juicePress: Example = {
  // The plate comes down, somebody made it into the hole, and others did not.
  referenceStep: 138,
  seed: 2,
  figureCount: 4,
  own: 1,
  createRandom,

  steer(game) {
    const readDetails = () => game.details as JuicePressDetails;
    const { figureCount } = readDetails();
    const presses = countPresses(figureCount);
    return (pawns, step) =>
      pawns.map((pawn, position) => {
        if (position < presses) {
          const press = readPress(pawn);
          const x = Math.floor(step / 14) % 2 === 0 ? 1 : -1;
          const isReady =
            press.phase === "UP" && press.phaseSteps > 40 && step % 2 === 0;
          return { ...idle, x, jump: isReady };
        }
        const { plates } = readDetails();
        const press = findPressBelow(pawn.x, figureCount);
        const { plate } = readPress(pawns[press] ?? pawn);
        const holes = findHoles(pawns, plates, press);
        const own = holes.toSorted(
          (one, other) =>
            findWayToHole(pawn, [one]) - findWayToHole(pawn, [other]),
        )[(position - presses) % 2 === 0 ? 0 : holes.length - 1];
        const isLazy = plate >= (lazyFrom[position - presses] ?? 0);
        if (!own || isLazy) return idle;
        const pressKey = (way: number) =>
          Math.abs(way) > rules.safeRadius / 3 ? Math.sign(way) : 0;
        return {
          ...idle,
          x: pressKey(own.x - pawn.x),
          z: pressKey(own.z - pawn.z),
        };
      });
  },
};
