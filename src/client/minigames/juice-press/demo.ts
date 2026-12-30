import {
  createJuicePressRules,
  findHalfWidth,
  findHoles,
  findPressBelow,
  findPressX,
  findWayToHole,
  isOperator,
  type JuicePressDetails,
  readPress,
  type Spot,
} from "../../../shared/minigames/juice-press.ts";
import { idle, type Pawn } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";
import { steerTo } from "../steer-to.ts";

/** When the plates fall. The star makes it once, and is too late once. */
const firstDrop = 95;
const secondDrop = firstDrop + 104;

export const juicePressDemo: Demo = {
  start(figureCount, own) {
    const game = createJuicePressRules({
      figureCount,
      random: createRandom(11),
    });
    const isOperated = own >= 0 && isOperator(own, figureCount);
    const runners = figureCount < 6 ? 1 : 2;
    const star = own >= 0 ? own : runners;
    const readPlates = () => (game.details as JuicePressDetails).plates;

    const findGoal = (position: number, pawn: Pawn, pawns: readonly Pawn[]) => {
      const press = findPressBelow(pawn.x, figureCount);
      const holes = findHoles(pawns, readPlates(), press).toSorted(
        (one, other) =>
          findWayToHole(pawn, [one]) - findWayToHole(pawn, [other]),
      );
      return holes[position % 2 === star % 2 ? 0 : holes.length - 1];
    };

    /** The corner of a press that is the furthest away from any light. */
    const findDarkness = (pawn: Pawn, pawns: readonly Pawn[]): Spot => {
      const press = findPressBelow(pawn.x, figureCount);
      const holes = findHoles(pawns, readPlates(), press);
      const middle = findPressX(press, figureCount);
      const [reachX, reachZ] = [findHalfWidth(figureCount) - 1, 2];
      const corners = [-1, 1].flatMap((side) =>
        [-1, 1].map((end) => ({ x: middle + side * reachX, z: end * reachZ })),
      );
      return corners.toSorted(
        (one, other) => findWayToHole(other, holes) - findWayToHole(one, holes),
      )[0] as Spot;
    };

    return {
      rules: game,
      star,
      length: 300,
      captions: isOperated
        ? [
            { from: 0, text: "Schieb die Lichter weg von den anderen" },
            { from: firstDrop, text: "Zuschlagen: Platte runter!" },
            { from: secondDrop + 14, text: "Jeder Treffer füllt dein Glas" },
          ]
        : [
            { from: 0, text: "Lauf ins Licht, bevor die Platte fällt" },
            { from: firstDrop + 12, text: "Im Licht passiert dir nichts" },
            { from: secondDrop - 30, text: "Daneben? Dann bist du Saft" },
          ],
      steer: (pawns, step) =>
        pawns.map((pawn, position) => {
          if (isOperator(position, figureCount)) {
            const isTime = step === firstDrop || step === secondDrop;
            const x = Math.floor(step / 26) % 2 === 0 ? 1 : -1;
            return { ...idle, x: isOperated ? x : 0, jump: isTime };
          }
          const goal: Spot | undefined = findGoal(position, pawn, pawns);
          const isSecond = step > secondDrop - 70;
          // Somebody has to become juice, or nobody understands it.
          const isLate = position === (isOperated ? runners : star);
          if (isSecond && isLate) {
            // Strolls into the dark, and only runs when the plate already falls.
            const { phase } = readPress(pawns[0] as Pawn);
            const isRunning = phase === "FALLING" && goal !== undefined;
            return steerTo(pawn, isRunning ? goal : findDarkness(pawn, pawns));
          }
          const begins = position === star ? 34 : 18;
          return goal && step > begins ? steerTo(pawn, goal, 0.3) : idle;
        }),
    };
  },
};
