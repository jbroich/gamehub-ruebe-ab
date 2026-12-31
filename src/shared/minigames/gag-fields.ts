import { wayFrom } from "../movement.ts";
import { findAlley } from "./alley-painters.ts";
import { findMachines, findYard as findBottleYard } from "./bottle-hunt.ts";
import { findYard as findWasteYard } from "./bulky-waste.ts";
import type { Place } from "./circle.ts";
import { findPanRadius } from "./frying-pan.ts";
import type { GagField } from "./gag-rain.ts";
import { planKitchen } from "./last-order.ts";
import { roomHalfDepth, roomHalfWidth } from "./short-circuit.ts";
import { findHalfDepth, shelfHalfWidth } from "./stocktaking.ts";
import { findRoof } from "./wrecking-ball.ts";

/** Something that has fallen down must not lie half below a machine. */
const obstacleGap = 0.7;

/**
 * Into which games gags fall, by the names of the games: those in which nobody
 * could do anything to anybody but shove them.
 */
export const gagFields: Readonly<
  Record<string, (figureCount: number) => GagField>
> = {
  "alley-painters": findAlley,
  "bottle-hunt": (figureCount) => {
    const obstacles = findMachines(figureCount).flatMap(
      (machine) => machine.obstacles,
    );
    return {
      ...findBottleYard(figureCount),
      isBlocked: ({ x, z }: Place) =>
        obstacles.some(
          (obstacle) => wayFrom(obstacle, x, z).distance < obstacleGap,
        ),
    };
  },
  "bulky-waste": findWasteYard,
  "frying-pan": (figureCount) => {
    const radius = findPanRadius(figureCount);
    return { halfWidth: radius, halfDepth: radius, isRound: true };
  },
  "last-order": planKitchen,
  "short-circuit": () => ({
    halfWidth: roomHalfWidth,
    halfDepth: roomHalfDepth,
  }),
  stocktaking: (figureCount) => ({
    halfWidth: shelfHalfWidth,
    halfDepth: findHalfDepth(figureCount),
  }),
  "wrecking-ball": findRoof,
};
