import {
  createSausageRopeRules,
  type PlannedSwing,
  sausageRope,
} from "../../../shared/minigames/sausage-rope.ts";
import { idle, type Input } from "../../../shared/movement.ts";
import type { Demo } from "../minigame.ts";

/** The first sweep, how far away the next ones are, and what the cooks do. */
const firstSweep = 78;
const tricks: readonly (readonly [
  length: number,
  wait: number,
  turns: boolean,
])[] = [
  [54, 0, false],
  [50, 24, false],
  [54, 0, false],
  [50, 18, true],
  [46, 0, false],
];
/** In this one, the star is fooled like everybody else the first time. */
const fooledIn = 2;
/** So long before a sweep, it is time to jump. */
const lead = 8;

/** Two clean jumps, one much too early, and then it watches the cooks. */
export const sausageRopeDemo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    const plan = planDemo();
    const rules = createSausageRopeRules(
      // Whatever comes after the plan is not part of the example anymore.
      { figureCount, random: () => 0.9 },
      plan,
    );
    const sweeps = plan.flatMap(({ fall }) => fall?.to ?? []);
    const hesitatesAt = plan[fooledIn]?.topAt ?? 0;
    const hitAt = sweeps[fooledIn] ?? 0;
    const turnsAt = plan[4]?.topAt ?? 0;

    /** When somebody jumps for a sweep. */
    function findJump(position: number, index: number): number {
      const sweep = sweeps[index] ?? Infinity;
      const isFooled = position === star && index === fooledIn;
      const { from = 0, topAt = 0 } = plan[index] ?? {};
      if (isFooled) return 2 * topAt - from - lead;
      // Nobody does anything at exactly the same time as somebody else.
      const variety = position === star ? 0 : ((position * 2) % 5) - 2;
      return sweep - lead + variety;
    }

    return {
      rules,
      star,
      length: (sweeps.at(-1) ?? 0) + 14,
      captions: [
        { from: 0, text: "Die Wurst kommt. Spring drüber!" },
        { from: hesitatesAt, text: "Oh. Sie zögert, und du bist schon oben." },
        { from: hitAt, text: "KLATSCH! Das gibt eine Beule." },
        { from: turnsAt, text: "Und mal kommt sie andersrum." },
      ],
      steer: (pawns, step) =>
        pawns.map((_, position): Input => {
          const isJumping = sweeps.some((_sweep, index) => {
            const at = findJump(position, index);
            return step >= at && step < at + 4;
          });
          return { ...idle, jump: isJumping };
        }),
    };
  },
};

function planDemo(): PlannedSwing[] {
  const { firstTop } = sausageRope;
  const swings: PlannedSwing[] = [
    {
      chain: 0,
      from: 0,
      topAt: firstTop,
      side: 1,
      isFirst: true,
      fall: { from: firstTop + 12, to: firstSweep, side: 1 },
    },
  ];
  let at = firstSweep;
  let side: 1 | -1 = 1;
  for (const [length, wait, turns] of tricks) {
    const topAt = at + length / 2;
    const from = at;
    const before = side;
    if (turns) side = side === 1 ? -1 : 1;
    at = topAt + wait + length / 2;
    const fall = { from: topAt + wait, to: at, side };
    swings.push({ chain: 0, from, topAt, side: before, fall });
  }
  return swings;
}
