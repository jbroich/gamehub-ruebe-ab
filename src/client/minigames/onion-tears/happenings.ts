import type { Ending } from "../../../shared/minigames/onion-tears.ts";
import type { Happening, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import type { OnionWatch } from "./onion-watch.ts";

/** Above the onion. In front of a face, a sign would hide what is funny. */
const place: ScenePlace = [0, 1.75, -0.4];
/** Whoever was brave is told by what happens to the other one. */
const answers: Readonly<Record<Ending, Omit<Happening, "position"> | null>> = {
  LATE: { kind: "HIT", at: place, text: "Zu spät!" },
  COWARD: { kind: "LOSE", at: place, text: "Feigling!" },
  BRAVE: null,
};

/** How both got through a slice, as soon as that is to be seen. */
export function createOnionHappenings(
  watch: OnionWatch,
): (moment: Moment) => readonly Happening[] {
  /** How many slices were already told. Unknown until the page has seen one. */
  let toldSlices: number | undefined;

  return (moment) => {
    const { seenStep } = moment;
    const seen = watch.details.log.filter(({ step }) => step <= seenStep);
    const fresh = seen.slice(toldSlices ?? seen.length);
    toldSlices = seen.length;
    return fresh.flatMap(({ endings }) =>
      endings.flatMap((ending, position): Happening[] => {
        const answer = answers[ending];
        return answer ? [{ ...answer, position }] : [];
      }),
    );
  };
}
