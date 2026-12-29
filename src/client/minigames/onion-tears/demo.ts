import {
  createOnionTearsRules,
  type OnionTearsDetails,
} from "../../../shared/minigames/onion-tears.ts";
import { idle } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/**
 * How many steps before the knife both close their eyes, slice by slice. First,
 * the star is a coward, and then the other one dares too much.
 */
const starMargins = [24, 14];
const rivalMargins = [8, -8];
const length = 372;
/** So long after the first slice, the other one rubs their eyes. */
const rubsAfter = 66;

export const demo: Demo = {
  start(_, own) {
    const star = Math.max(0, own);
    const create = () => {
      const start = { figureCount: 2, random: createRandom(13) };
      return createOnionTearsRules(start, 0);
    };
    const steerFor = (rules: ReturnType<typeof create>) => (step: number) => {
      const { cut, log } = rules.details as OnionTearsDetails;
      return [0, 1].map((position) => {
        const margins = position === star ? starMargins : rivalMargins;
        const closesAt = cut.cutAt - (margins[log.length] ?? 0);
        const rubsAt = (log[0]?.step ?? Infinity) + rubsAfter;
        const isRubbing = position !== star && step >= rubsAt;
        const isClosing = step >= closesAt && step < closesAt + 4;
        const jump = isClosing || (isRubbing && step < rubsAt + 4);
        return { ...idle, jump };
      });
    };
    // Played once in advance, to know when there is something to say.
    const rehearsal = create();
    const press = steerFor(rehearsal);
    for (let step = 1; step <= length; step++) {
      rehearsal.step(rehearsal.pawns, press(step), step);
    }
    const [first = 0, second = 0] = rehearsal.details.log.map(
      ({ step }) => step,
    );
    const rules = create();
    const steer = steerFor(rules);
    return {
      rules,
      star,
      steer: (_pawns, step) => steer(step),
      length,
      captions: [
        { from: 0, text: "Ist der Ring zu, fällt das Messer" },
        { from: first, text: "Wer zuerst zumacht, kriegt eine Träne" },
        { from: second, text: "Zu spät! Zwiebel im Auge, noch eine Träne" },
        { from: second + 58, text: "Bei drei Tränen ist Schluss" },
      ],
    };
  },
};
