import type { Pair } from "../../../shared/minigames/duel.ts";
import {
  createFeintRules,
  feint,
  type FeintMove,
  pressMove,
} from "../../../shared/minigames/feint.ts";
import { idle, type Input } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/** What the star does, and what the other one does. */
const plan: readonly Pair<FeintMove>[] = [
  ["STRIKE", "FEINT"],
  ["FEINT", "STRIKE"],
  // It has rested for so long that it takes three teeth at once.
  ["BLOCK", "STRIKE"],
];
/** After they may, so that everybody has read what it is about. */
const thinkingSteps = 34;
const pressedSteps = 4;
/** From one exchange to the next one. */
const pace = thinkingSteps + feint.hushSteps + feint.showSteps;

export const feintDemo: Demo = {
  /** Everybody sees the keys of their own side. */
  start(figureCount, own) {
    const star = own === 1 ? 1 : 0;
    const rules = createFeintRules({ figureCount, random: createRandom(1) });
    const captionAt = (exchange: number) =>
      Math.round(exchange * pace + thinkingSteps + feint.hushSteps + 8);
    return {
      rules,
      star,
      length: captionAt(plan.length - 1) + 62,
      captions: [
        { from: 0, text: "Beide wählen heimlich, dann knallt es" },
        { from: captionAt(0), text: "Schlag trifft, wer täuscht" },
        { from: captionAt(1), text: "Umgekehrt kostet es dich Zähne" },
        {
          from: captionAt(2),
          text: "Block! Lange geschont trifft er dreifach",
        },
      ],
      steer(_, step) {
        const { log, opensAt } = rules.details;
        const waited = step - opensAt - thinkingSteps;
        const moves = plan[log.length];
        const press = (position: 0 | 1): Input => {
          // The other one is a bit slower, or it would look like a mirror.
          const late = position === star ? 0 : 3;
          const isPressing = waited >= late && waited < late + pressedSteps;
          const move = moves?.[position === star ? 0 : 1];
          return isPressing && move ? pressMove(move, position) : idle;
        };
        return [press(0), press(1)];
      },
    };
  },
};
