import type { BoardEvent } from "../../../shared/board.ts";
import type { Cue } from "./director.ts";

/**
 * Two figures face to face, because one takes something from the other. On the
 * map, they may be far apart, and nobody would see where the cash comes from.
 */
export interface CloseUp {
  readonly cue: Cue;
  readonly giver: number;
  readonly taker: number;
  /** Where they meet */
  readonly pad: number;
}

/** Who takes something from whom. Whoever is broke has nothing to give. */
export function findHandover(
  event: BoardEvent,
): { readonly giver: number; readonly taker: number } | undefined {
  switch (event.type) {
    case "TOLL_PAID":
      if (event.amount === 0) return undefined;
      return { giver: event.figure, taker: event.owner };
    case "TURF_TAKEN_OVER":
      return { giver: event.previousOwner, taker: event.figure };
    case "DUEL_WON":
      if (event.amount === 0) return undefined;
      return { giver: event.loser, taker: event.winner };
    default:
      return undefined;
  }
}

/**
 * @param isHeld Whether nothing else happens yet. After that, somebody may walk
 *   on, and everybody has to be back on their own pad.
 * @param pads Where the figures stand
 */
export function findCloseUp(
  running: readonly Cue[],
  isHeld: (cue: Cue) => boolean,
  pads: readonly number[],
  turn: number | undefined,
): CloseUp | undefined {
  const cue = running.findLast(({ event }) => findHandover(event));
  const pair = cue && findHandover(cue.event);
  if (!cue || !pair || !isHeld(cue)) return undefined;
  const { event } = cue;
  // A duel is over where it began, at whoever has the turn.
  const pad = "pad" in event ? event.pad : pads[turn ?? pair.taker];
  return pad === undefined ? undefined : { cue, ...pair, pad };
}
