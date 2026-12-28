import {
  sideOf,
  type Course,
  type Situation,
} from "../../../shared/minigames/wobbly-stack.ts";
import type { Happening, MinigameRound } from "../minigame.ts";

/** Where the news about a pull fly up, so that they do not hide the stack. */
const newsHeight = 2;

/** Tells everybody that a pull went well, or that it did not. */
export function createWobblyStackNews(
  course: Course,
): NonNullable<MinigameRound["findHappenings"]> {
  /** Up to which pull everything is told. */
  let toldPulls = 0;

  return ({ phase, step }) => {
    if (phase !== "PLAYING") return [];
    const situation = course.at(Math.floor(step));
    const happenings: Happening[] = [];
    if (isDecided(situation) && situation.pullCount > toldPulls) {
      toldPulls = situation.pullCount;
      const by = situation.pulled?.by ?? 0;
      const at = [sideOf(by) * 2.7, newsHeight, 0.35] as const;
      happenings.push(
        situation.phase === "FALLEN"
          ? { kind: "HIT", position: by, at, text: "Rums!" }
          : { kind: "BRING", position: by, at, text: "Hält!" },
      );
    }
    return happenings;
  };
}

function isDecided({ phase }: Situation): boolean {
  return phase !== "PULLING" && phase !== "BREATHING";
}
