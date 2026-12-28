import {
  type Beat,
  createCranePullRules,
  teamOf,
} from "../../../shared/minigames/crane-pull.ts";
import { idle, type Pawn } from "../../../shared/movement.ts";
import type { Demo } from "../minigame.ts";

/** The star cannot wait for this blow, and pulls so many steps too early. */
const hasty = { blow: 2, steps: 11 } as const;
/** By how many steps the others miss it, so that they look like people. */
const habits = [0, 1, 0, -1, 1, 0] as const;

export const cranePullDemo: Demo = {
  start(figureCount, own) {
    // Without any luck, the sixth blow is the first one that gets stuck.
    const rules = createCranePullRules({ figureCount, random: () => 0 });
    const star = Math.max(0, own);
    const ownTeam = teamOf(star, figureCount);
    /** All blows so far, because the rules only remember the latest ones. */
    let beats: readonly Beat[] = [];

    /** When somebody pulls for this blow, if at all. */
    const findPull = (
      { at, isStuck }: Beat,
      blow: number,
      position: number,
    ) => {
      const isOwnTeam = teamOf(position, figureCount) === ownTeam;
      // The other team does not look, and only half of it keeps time.
      if (isStuck) return isOwnTeam ? undefined : at;
      if (position === star && blow === hasty.blow) return at - hasty.steps;
      if (!isOwnTeam && (blow + position) % 2 === 0) return undefined;
      return at + (position === star ? 0 : (habits[position] ?? 0));
    };

    return {
      rules,
      star,
      length: 270,
      captions: [
        { from: 0, text: "Alle zugleich, wenn die Ramme knallt" },
        { from: 97, text: "Zu früh: du stolperst, die Kiste rutscht" },
        { from: 145, text: "Im Takt hebt ihr zusammen am meisten" },
        { from: 192, text: "Rotes Kreuz? Dann nicht ziehen!" },
      ],
      steer(pawns: readonly Pawn[], step) {
        const latest = rules.details.beats.at(-1);
        if (latest && latest.from !== beats.at(-1)?.from) {
          beats = [...beats, latest];
        }
        return pawns.map((_, position) => {
          const isPulling = beats.some((beat, blow) => {
            const pull = findPull(beat, blow, position);
            if (pull === undefined) return false;
            const since = step - Math.round(pull);
            // Nobody lets go of a key at once.
            return since >= 0 && since < 5;
          });
          return { ...idle, jump: isPulling };
        });
      },
    };
  },
};
