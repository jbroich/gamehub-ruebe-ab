import {
  Chains,
  type CrateChainDetails,
} from "../../../src/shared/minigames/crate-chain.ts";
import { idle } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

/** So long, everybody holds on to things. Not everybody is equally quick. */
const holds = [9, 6, 12, 8, 14, 7] as const;
/** What somebody lets fall: the figure, and the number of the goods. */
const slips = [
  [3, 1],
  [1, 6],
] as const;

export const crateChain: Example = {
  // Goods are in the air in both chains, and a melon has just burst.
  referenceStep: 327,
  seed: 14,
  figureCount: 4,
  characters: [3, 0, 5, 2, 1, 4],
  own: 1,
  // The rules draw nothing but the seed, and this makes it the same.
  createRandom: (seed) => () => seed / 2 ** 31,

  /** Everybody catches in the right moment, except for what they let fall. */
  steer({ details }) {
    const { seed, figureCount } = details as CrateChainDetails;
    const chains = new Chains({ seed, figureCount, presses: [] });
    return (pawns, step) => {
      const state = chains.stateAt(step - 1);
      const inputs = pawns.map((_, position) => {
        const { team, place } = chains.findPlace(position);
        const { hands, flights } = state[team];
        const holding = hands[place]?.holds;
        const wait = holds[position] ?? 8;
        if (holding) return { ...idle, jump: step >= holding.since + wait };
        const coming = flights.find(
          ({ to, arrivesAt, caughtAt, lostAt }) =>
            to === place &&
            arrivesAt === step &&
            caughtAt === undefined &&
            lostAt === undefined,
        );
        const isSlip = slips.some(
          ([who, id]) => who === position && id === coming?.id,
        );
        return { ...idle, jump: coming !== undefined && !isSlip };
      });
      // Follows the same presses as the rules, which get the same inputs.
      chains.move(pawns, inputs, step);
      chains.confirm();
      return inputs;
    };
  },
};
