import {
  type BlackMarketDetails,
  type Crate,
  createBlackMarketRules,
} from "../../../shared/minigames/black-market.ts";
import { idle, type Input } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/**
 * The first crate is worth it, and the star gets it for less. In the second one,
 * the star sees something through the crack that the others do not, and leaves it
 * to them.
 */
const starBids = [4, 0];
const otherBids = [
  [2, 1, 3, 0, 2],
  [6, 4, 3, 5, 2],
];
/** So long after the first bid, everybody is done. */
const doneAfter = 30;

export const demo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    const everybody = Array.from({ length: figureCount }, (_, index) => index);
    const crates: readonly Crate[] = [
      {
        shown: ["SILVER", "TRUFFLE"],
        hidden: [],
        glimpses: [],
        lots: everybody,
      },
      {
        shown: ["GOLD"],
        hidden: ["STINK_BOMB", "RAT"],
        glimpses: everybody.map((at) => (at === star ? "STINK_BOMB" : "RAT")),
        lots: everybody,
      },
    ];
    const start = { figureCount, random: createRandom(1) };
    const rules = createBlackMarketRules(start, crates);
    const goalOf = (position: number, crate: number): number => {
      if (position === star) return starBids[crate] ?? 0;
      const rival = position < star ? position : position - 1;
      return otherBids[crate]?.[rival] ?? 0;
    };
    return {
      rules,
      star,
      steer(pawns, step) {
        const { log, opensAt } = rules.details as BlackMarketDetails;
        const since = step - opensAt;
        return pawns.map((_, position): Input => {
          if (since >= doneAfter + 2 * position) return { ...idle, jump: true };
          // One press after the other, slowly enough to count along.
          const presses = Math.floor(since / 4);
          const isDown = since >= 0 && since % 4 < 2;
          return isDown && presses < goalOf(position, log.length)
            ? { ...idle, x: 1 }
            : idle;
        });
      },
      length: 442,
      captions: [
        { from: 0, text: "Alle bieten heimlich auf dieselbe Kiste" },
        { from: 114, text: "Das höchste Gebot zahlt und kriegt alles" },
        { from: 218, text: "Durch den Ritz sieht jeder was anderes" },
        { from: 296, text: "Müll drin? Lass sie die anderen kaufen" },
      ],
    };
  },
};
