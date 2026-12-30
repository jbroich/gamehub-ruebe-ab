import {
  canDrop,
  createCrateCrazeRules,
  findHookX,
  windAt,
} from "../../../shared/minigames/crate-craze.ts";
import { shapeOf } from "../../../shared/minigames/crate-tower.ts";
import { idle, type Input } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

const star = 0;
/** Builds a bit further to the side with every crate, until it all falls. */
const bungler = 1;
/**
 * How far beside the top of the tower somebody lets go, crate after crate. Whoever
 * bungles measures from its foot, and does not see that it leans.
 */
const aims: readonly (readonly number[])[] = [
  [0, 0.02, 0, -0.02, 0],
  [0.1, 0.45, 0.65, 0.7, 0.6],
  [0.05, -0.1, 0.08, -0.06, 0],
  [-0.12, 0.08, 0, -0.1, 0.06],
  [0, -0.1, 0.12, 0.05, -0.1],
  [0.1, -0.06, -0.12, 0.1, 0.02],
];
/** How often a crate passes that place before they do so. */
const patience = [0, 0, 1, 2, 1, 2];

export const crateCrazeDemo: Demo = {
  start(figureCount) {
    const rules = createCrateCrazeRules({
      figureCount,
      random: createRandom(1),
    });
    const { yard } = rules;
    const known = rules.pawns.map(() => ({ number: -1, passes: 0, side: 0 }));

    return {
      rules,
      star,
      length: 400,
      captions: [
        { from: 0, text: "Lass die Kiste über deinem Turm los" },
        { from: 80, text: "Mittig drauf, dann steht er gerade" },
        { from: 210, text: "Eine Böe schiebt alles nach rechts" },
        { from: 262, text: "Wer schief baut, macht Brennholz" },
        { from: 335, text: "Nach dem Sturm zählt jede Kiste, die steht" },
      ],
      steer: (pawns, step) =>
        pawns.map((_, position): Input => {
          const site = yard.siteAt(position, step - 1);
          const memory = known[position];
          if (!memory || !canDrop(site, step)) return idle;
          const { top } = shapeOf(site.tower);
          const aim = aims[position]?.[site.number % 5] ?? 0;
          const x = findHookX(site, step, windAt(yard.gusts, step));
          const goal = position === bungler ? aim : top.x + aim;
          const side = Math.sign(x - goal);
          if (site.number !== memory.number) {
            Object.assign(memory, { number: site.number, passes: 0, side });
          }
          if (side === memory.side) return idle;
          memory.side = side;
          const passes = patience[position] ?? 0;
          return { ...idle, jump: memory.passes++ >= passes };
        }),
    };
  },
};
