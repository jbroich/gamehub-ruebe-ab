import {
  beats,
  createSmugglerBoatRules,
  findBench,
  type SmugglerBoatDetails,
} from "../../../shared/minigames/smuggler-boat.ts";
import { idle } from "../../../shared/movement.ts";
import type { Demo } from "../minigame.ts";

/** How late somebody pulls, in steps, for the beats of the example. */
const mistakes = [undefined, 13, 1, 0, 1, 0, 1] as const;
const holdSteps = 5;
const length = 330;
const [, second = 0, , fourth = 0] = beats;

/** Once alone and too late, and then with the whole crew. */
export const smugglerBoatDemo: Demo = {
  start(figureCount, own) {
    const rules = createSmugglerBoatRules({ figureCount, random: () => 0 });
    const details = rules.details as SmugglerBoatDetails;
    const star = Math.max(0, own);
    const { team } = findBench(details, star);
    return {
      rules,
      star,
      steer: (pawns, step) =>
        pawns.map((_, position) => {
          const isCrew = findBench(details, position).team === team;
          const jump = beats.some((beat, index) => {
            const late = position === star ? mistakes[index] : 0;
            if (late === undefined) return false;
            // The others never quite manage it, so everybody sees who is fast.
            const lag = isCrew ? late : 6 + ((position + index) % 3) * 2;
            return step >= beat + lag && step < beat + lag + holdSteps;
          });
          return { ...idle, jump };
        }),
      length,
      captions: [
        { from: 0, text: "Der gelbe Ring schließt sich ums Boot" },
        { from: second - 8, text: "Zu spät gedrückt: kaum Schwung" },
        { from: second + 36, text: "Drück, wenn er das Boot berührt" },
        { from: fourth + 6, text: "Alle gleichzeitig: Das Boot fliegt!" },
      ],
    };
  },
};
