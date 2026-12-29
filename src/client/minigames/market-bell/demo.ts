import {
  createMarketBellRules,
  type Signal,
} from "../../../shared/minigames/market-bell.ts";
import { idle, type Input } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/** First the pan, and in the second round the horn before the bell. */
const seed = 14_694;
/** From a signal to the blow, as for somebody who is wide awake, or not. */
const [quick, slow] = [10, 19];

/** In which step what sounds, with this seed. */
const [panAt, hornAt, bellAt] = [43, 192, 245];

export const marketBellDemo: Demo = {
  start(figureCount, own) {
    const star = own === 1 ? 1 : 0;
    const rules = createMarketBellRules({
      figureCount,
      random: createRandom(seed),
    });
    return {
      rules,
      star,
      length: bellAt + 95,
      captions: [
        { from: 0, text: "Warte auf die Glocke" },
        { from: panAt + slow, text: "Nur die Pfanne! Das kostet den Punkt" },
        { from: hornAt - 6, text: "Auch bei der Hupe: stillhalten" },
        { from: bellAt, text: "DONG! Wer zuerst zuschlägt, kriegt den Punkt" },
        { from: bellAt + 48, text: "Drei Punkte gewinnen" },
      ],
      steer(_, step) {
        const last = rules.details.log.at(-1);
        const heard = last && "signal" in last ? last : undefined;
        const strikes = (delay: number, isTaken: (one: Signal) => boolean) =>
          heard !== undefined &&
          step === heard.step + delay &&
          isTaken(heard.signal);
        return [0, 1].map((position): Input => {
          if (position === star) {
            return {
              ...idle,
              jump: strikes(quick, (signal) => signal === "BELL"),
            };
          }
          // Falls for the pan, is angry about it, and has learned from it.
          const isAngry = step === panAt + slow + 74;
          const jump = strikes(slow, (signal) => signal !== "HORN");
          return { ...idle, jump: jump || isAngry };
        });
      },
    };
  },
};
