import {
  type CounterfeitDetails,
  type CounterfeitSecrets,
  flaws,
  type Note,
} from "../../shared/minigames/counterfeit.ts";
import { idle } from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";
import type { Observation } from "./observation.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** So long it looks at least and at most at a note. */
  fastest: number;
  slowest: number;
  /** How likely it overlooks the flaw that is hardest to find. */
  blindness: number;
  /** How likely it takes a stain for a flaw. */
  distrust: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { fastest: 26, slowest: 64, blindness: 0.3, distrust: 0.07 },
  AVERAGE: { fastest: 24, slowest: 60, blindness: 0.24, distrust: 0.055 },
  STRONG: { fastest: 22, slowest: 56, blindness: 0.18, distrust: 0.04 },
};

/** How much faster or slower somebody may be in one game. */
const dayForm = 0.16;

/** Looks at its own notes and nothing else, like everybody at the table. */
export function createCounterfeitBot(
  observe: () => Observation<CounterfeitDetails, CounterfeitSecrets>,
  { strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  /** Everybody has better and worse evenings. */
  const pace = 1 + dayForm * (2 * random() - 1);
  let plan: { note: number; throwsAt: number; side: 1 | -1 } | undefined;

  function judge({ flaw, number }: Note, step: number) {
    const difficulty = flaw ? (flaws.indexOf(flaw) + 1) / flaws.length : 1;
    const isWrong =
      random() < (flaw ? weakness.blindness * difficulty : weakness.distrust);
    const isFake = (flaw !== undefined) !== isWrong;
    const { fastest, slowest } = weakness;
    // Real notes take the longest, because there is always one more corner.
    const longest = Math.round(
      fastest + (slowest - fastest) * (0.5 + difficulty / 2),
    );
    const time = Math.round(pace * drawInteger(random, fastest, longest));
    return {
      note: number,
      throwsAt: step + time,
      side: isFake ? -1 : 1,
    } as const;
  }

  return (_, step) => {
    const { note } = observe().privateDetails;
    if (!note || step < note.shownAt) return idle;
    if (plan?.note !== note.number) plan = judge(note, step);
    return step === plan.throwsAt ? { ...idle, x: plan.side } : idle;
  };
}
