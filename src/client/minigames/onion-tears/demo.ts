import {
  createOnionTearsRules,
  type OnionTearsDetails,
} from "../../../shared/minigames/onion-tears.ts";
import { idle } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/**
 * How many steps before the knife both close their eyes, slice by slice. First,
 * the star is a coward, then braver, and then the other one dares too much.
 */
const starMargins = [21, 5, 6];
const rivalMargins = [9, 14, -8];
const length = 372;

export const demo: Demo = {
  start(_, own) {
    const star = Math.max(0, own);
    const create = () => {
      const start = { figureCount: 2, random: createRandom(4) };
      return createOnionTearsRules(start, 0);
    };
    const steerFor = (rules: ReturnType<typeof create>) => (step: number) => {
      const { cut, log } = rules.details as OnionTearsDetails;
      return [0, 1].map((position) => {
        const margins = position === star ? starMargins : rivalMargins;
        const closesAt = cut.cutAt - (margins[log.length] ?? 0);
        return { ...idle, jump: step >= closesAt && step < closesAt + 4 };
      });
    };
    // Played once in advance, to know when there is something to say.
    const rehearsal = create();
    const press = steerFor(rehearsal);
    for (let step = 1; step <= length; step++) {
      rehearsal.step(rehearsal.pawns, press(step), step);
    }
    const [first = 0, second = 0, third = 0] = rehearsal.details.log.map(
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
        { from: second, text: "Länger offen: Träne für den anderen" },
        { from: third, text: "Zu spät! Zwiebel im Auge, gewonnen" },
      ],
    };
  },
};
