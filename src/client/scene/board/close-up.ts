import type { BoardEvent } from "../../../shared/board.ts";
import type { Cue, Director } from "./director.ts";
import { ownerShownMs, takerShownMs } from "./timing.ts";

/**
 * Right in front of whoever loses something, and then of whoever gets it.
 * Everybody stays on their own pad, only the camera goes from one to the other.
 */
export interface CloseUp {
  readonly cue: Cue;
  readonly figure: number;
  readonly isGiving: boolean;
}

/** Who takes something from whom. Whoever is broke has nothing to give. */
export function findHandover(
  event: BoardEvent,
): { readonly giver: number; readonly taker: number } | undefined {
  switch (event.type) {
    case "TOLL_PAID":
      if (event.amount === 0) return undefined;
      return { giver: event.figure, taker: event.owner };
    case "CASH_STOLEN":
      return { giver: event.other, taker: event.figure };
    case "TURF_TAKEN_OVER":
      return { giver: event.previousOwner, taker: event.figure };
    case "DUEL_WON":
      if (event.amount === 0) return undefined;
      return { giver: event.loser, taker: event.winner };
    default:
      return undefined;
  }
}

/** Only as long as nothing else happens. After that, somebody may walk on. */
export function findCloseUp(
  director: Pick<Director, "running" | "isHeld" | "ageOf">,
): CloseUp | undefined {
  const cue = director.running.findLast(({ event }) => findHandover(event));
  const pair = cue && findHandover(cue.event);
  if (!cue || !pair || !director.isHeld(cue)) return undefined;
  const age = director.ageOf(cue);
  // The turf changes hands where the new owner stands, so that comes first.
  const isGiving =
    cue.event.type === "TURF_TAKEN_OVER"
      ? age >= ownerShownMs
      : age < takerShownMs;
  return { cue, isGiving, figure: isGiving ? pair.giver : pair.taker };
}
