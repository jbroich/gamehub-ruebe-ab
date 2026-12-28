import {
  countPoints,
  createMarketBellRules,
  type Signal,
} from "../../../shared/minigames/market-bell.ts";
import { idle, type Input } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/** The bell, then a false signal, and then a false one before the bell. */
const seed = 3861;
/** From a signal to the blow, as for somebody who is wide awake, or not. */
const [quick, slow] = [8, 17];

export const marketBellDemo: Demo = {
  start(figureCount, own) {
    const star = own === 1 ? 1 : 0;
    const rules = createMarketBellRules({
      figureCount,
      random: createRandom(seed),
    });

    /** Falls for the first false signal, and has learned from it. */
    const isFooled = () => countPoints(rules.details.log)[1 - star] === 0;

    return {
      rules,
      star,
      length: 285,
      captions: [
        { from: 0, text: "Warte auf die Glocke" },
        { from: 43, text: "DONG! Wer zuerst zuschlägt, kriegt den Punkt" },
        { from: 99, text: "Nur die Pfanne! Das kostet den Punkt" },
        { from: 158, text: "Auch bei der Hupe: stillhalten" },
        { from: 203, text: "Zwei Treffer, gewonnen" },
      ],
      steer(_, step) {
        const last = rules.details.log.at(-1);
        const heard = last && "signal" in last ? last : undefined;
        const strikes = (delay: number, isTaken: (one: Signal) => boolean) =>
          heard !== undefined &&
          step === heard.step + delay &&
          isTaken(heard.signal);
        return [0, 1].map((position): Input => {
          const isStar = position === star;
          const jump = isStar
            ? strikes(quick, (signal) => signal === "BELL" || isFooled())
            : strikes(slow, (signal) => signal === "BELL");
          return { ...idle, jump };
        });
      },
    };
  },
};
