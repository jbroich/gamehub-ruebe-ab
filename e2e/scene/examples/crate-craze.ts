import {
  canDrop,
  findHookX,
  Yard,
  type CrateCrazeDetails,
} from "../../../src/shared/minigames/crate-craze.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** How far beside the middle everybody puts their crates, over and over. */
const aims = [
  [0.1, -0.2, 0.12, 0.05, -0.1],
  [-0.05, 0.1, 0, -0.1, 0.08],
  [0.22, 0.3, 0.16, 0.26, 0.24],
  [-0.12, 0.08, 0.2, -0.16, 0],
  [0, -0.1, 0.14, 0.1, -0.12],
  [0.16, -0.06, -0.14, 0.12, 0.02],
];
/** How often a crate passes the middle before they let go. */
const patience = [1, 0, 1, 2, 1, 2];

export const crateCraze: Example = {
  // The storm takes three towers at once, and only one of them stands.
  referenceStep: 944,
  seed: 3,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Everybody lets go right where they want to, however bad an idea that is. */
  steer(rules) {
    const yard = new Yard(rules.pawns.length);
    const passes = rules.pawns.map(() => ({ number: -1, count: 0, side: 0 }));
    return (_, step) => {
      yard.learn(rules.details as CrateCrazeDetails);
      return passes.map((known, position) => {
        const site = yard.siteAt(position, step - 1);
        if (!canDrop(site, step)) return idle;
        const aim = aims[position]?.[site.number % 5] ?? 0;
        const side = Math.sign(findHookX(site, step, 0) - aim);
        if (site.number !== known.number) {
          Object.assign(known, { number: site.number, count: 0, side });
        }
        if (side === known.side) return idle;
        known.side = side;
        const jump = known.count++ >= (patience[position] ?? 0);
        return { ...idle, jump };
      });
    };
  },
};
