import { mole, readSafe } from "../../../shared/minigames/mole.ts";
import type { Happening, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import type { MoleWatch } from "./mole-watch.ts";

/** Above the safe, where nobody's face is in the way. */
const aboveSafe = 1.75;

/**
 * What happens to the safe, for everybody at the same moment. Nothing here may
 * depend on the private details: what flies up can be seen from the next chair.
 */
export function createMoleHappenings(
  watch: MoleWatch,
): (now: Moment) => readonly Happening[] {
  /** How many gates were already told. Unknown until the page has seen one. */
  let toldGates: number | undefined;
  let wasOver: boolean | undefined;

  return (now) => {
    const gates = watch.findGates(now);
    const verdict = watch.findVerdict(now);
    const fresh = gates.slice(toldGates ?? gates.length);
    const isNewVerdict = verdict !== undefined && wasOver === false;
    toldGates = gates.length;
    wasOver = verdict !== undefined;
    const happenings: Happening[] = [];
    const at: ScenePlace = [readSafe(now.pawns).x, aboveSafe, 0.3];
    for (const { isCrash } of fresh) {
      happenings.push(
        isCrash
          ? { kind: "HIT", at, text: "Kracher!" }
          : { kind: "BRING", at, text: "Hält!" },
      );
    }
    if (verdict && isNewVerdict && verdict.accused.length > 0) {
      for (const position of verdict.moles) {
        happenings.push(
          verdict.hasCrewWon
            ? { kind: "HIT", position, text: "Erwischt!" }
            : { kind: "TAKE", position, text: "Ätsch!" },
        );
      }
    }
    return happenings;
  };
}

/** The good side of the first gate, which everybody may know. */
export function findPracticeTarget(
  watch: MoleWatch,
  moment: Moment,
): ScenePlace | undefined {
  const { practiceSide } = watch.details;
  if (!practiceSide || !watch.isPractice(moment)) return undefined;
  return [-practiceSide * mole.reach, 0, 2.4];
}
