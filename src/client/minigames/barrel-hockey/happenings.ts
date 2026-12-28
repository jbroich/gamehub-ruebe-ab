import type { Rink } from "../../../shared/minigames/barrel-hockey.ts";
import type { Happening } from "../minigame.ts";
import type { Moment } from "../moment.ts";

/** A shove takes fewer steps than this, a barrel more. */
const shovedSteps = 15;

/** Who has scored, so that the points fly up there, and who was in the way. */
export function createHappeningFinder(
  rink: Rink,
): (moment: Moment, before: Moment) => readonly Happening[] {
  let told = rink.details.goals.length;
  return ({ pawns, phase }, before) => {
    const { goals } = rink.details;
    const news = goals.slice(told);
    told = goals.length;
    if (phase !== "PLAYING") return [];
    const scored = news.map(({ by }): Happening => {
      return by < 0 ? { kind: "BRING" } : { kind: "BRING", position: by };
    });
    const flattened = pawns.flatMap((pawn, position): Happening[] => {
      const last = before.pawns[position]?.staggerSteps ?? 0;
      const isNew = pawn.staggerSteps > shovedSteps && last <= shovedSteps;
      return isNew ? [{ kind: "HIT", position, text: "Platt!" }] : [];
    });
    return [...scored, ...flattened];
  };
}
