import {
  type BlackIceDetails,
  blackIce as rules,
  findAimKeys,
  IceRink,
} from "../../../src/shared/minigames/black-ice.ts";
import { idle } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

/** What somebody does with a block. All numbers are steps. */
interface Plan {
  /** After the block came. */
  readonly beginsAt: number;
  /** So far next to the middle, somebody aims. One step turns the face by 0.02. */
  readonly aim: number;
  readonly windUp: number;
}

const turnPerStep = rules.turn;

/** One list for each figure, with one plan for each turn. */
const plans: readonly (readonly Plan[])[] = [
  [
    { beginsAt: 20, aim: 3, windUp: 13 },
    { beginsAt: 26, aim: -4, windUp: 15 },
    { beginsAt: 12, aim: 2, windUp: 21 },
    { beginsAt: 30, aim: 0, windUp: 14 },
  ],
  [
    { beginsAt: 14, aim: -2, windUp: 15 },
    { beginsAt: 34, aim: 0, windUp: 14 },
    { beginsAt: 45, aim: 5, windUp: 24 },
    { beginsAt: 22, aim: -3, windUp: 16 },
  ],
  [
    { beginsAt: 30, aim: 5, windUp: 12 },
    { beginsAt: 18, aim: -6, windUp: 16 },
    { beginsAt: 24, aim: 1, windUp: 23 },
    { beginsAt: 16, aim: 4, windUp: 15 },
  ],
  [
    { beginsAt: 25, aim: -5, windUp: 16 },
    { beginsAt: 22, aim: 4, windUp: 12 },
    { beginsAt: 34, aim: -1, windUp: 14 },
    { beginsAt: 28, aim: 2, windUp: 1 },
  ],
];

export const blackIce: Example = {
  // Three blocks show what they are worth, another one is on its way, and the own
  // figure gathers strength.
  referenceStep: 124,
  seed: 5,
  figureCount: 4,
  characters: [0, 1, 4, 3, 2, 5],
  own: 1,
  // The rules draw nothing but the seed, and this makes it the same.
  createRandom: (seed) => () => seed / 2 ** 31,

  steer(round) {
    // The same turns as in the rules, which decide when the next one begins.
    const readRink = () => new IceRink(round.details as BlackIceDetails);
    return (pawns, step) => {
      const rink = readRink();
      const turn = rink.findTurn(step);
      const age = step - (rink.turns[turn]?.begins ?? 0);
      const homes = rink.createPawns();
      return pawns.map((pawn, position) => {
        const ofFigure = plans[position % plans.length] ?? [];
        const plan = ofFigure[(turn + position) % ofFigure.length];
        if (!plan) return idle;
        const { beginsAt, aim, windUp } = plan;
        const home = homes[position] ?? pawn;
        const isTurn = age > 2 && age < beginsAt;
        const looksAt =
          pawn.facingX * home.facingZ - pawn.facingZ * home.facingX;
        const missing = aim * turnPerStep - looksAt;
        const isOff = isTurn && Math.abs(missing) > turnPerStep * 0.6;
        const keys = isOff ? findAimKeys(home, Math.sign(missing)) : idle;
        const isPulling = age >= beginsAt && age < beginsAt + windUp;
        return { ...keys, jump: isPulling };
      });
    };
  },
};
