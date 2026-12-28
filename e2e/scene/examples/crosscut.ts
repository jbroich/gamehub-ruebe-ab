import {
  crosscut as rules,
  findCrew,
  readJump,
  readSaw,
  teamOf,
} from "../../../src/shared/minigames/crosscut.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** By how many steps both teams are late. The left one is much better. */
const delays = [1, 5];

export const crosscut: Example = {
  // One pumpkin is far ahead, and somebody jumps onto its wedge. At the other
  // one, both pull at once.
  referenceStep: 514,
  seed: 1,
  figureCount: 6,
  own: 0,
  createRandom,

  steer({ pawns: { length: figureCount } }) {
    const hands = Array.from({ length: figureCount }, () => ({
      isHolding: false,
      changesAt: Infinity,
    }));
    return (pawns, step) =>
      pawns.map((pawn, position) => {
        const team = teamOf(position, figureCount);
        const crew = findCrew(team, figureCount);
        const saw = readSaw(pawns, crew);
        const hand = hands[position];
        if (!hand) return idle;
        if (position === crew.top) {
          const isOften = team === 0 && saw.pinch > 0.25;
          const isTurning = Math.abs(saw.blade) < rules.wedge.turn;
          const jumps = isOften && isTurning && readJump(pawn) === 0;
          return { ...idle, jump: jumps };
        }
        const way = saw.blade * (position === crew.left ? -1 : 1);
        const isForgotten = saw.restSteps > 8 && way < 0;
        const isTime = hand.isHolding ? way >= 1 : way <= -1 || isForgotten;
        if (isTime && hand.changesAt === Infinity) {
          // Somebody lets go far too late, every few seconds.
          const isLate = Math.floor(step / 90) % 3 === 2;
          const isStubborn = position === crew.right && team === 1 && isLate;
          hand.changesAt = step + (isStubborn ? 12 : (delays[team] ?? 0));
        }
        if (saw.jamSteps > 0) hand.isHolding = false;
        if (step >= hand.changesAt) {
          hand.isHolding = !hand.isHolding;
          hand.changesAt = Infinity;
        }
        return { ...idle, jump: hand.isHolding };
      });
  },
};
