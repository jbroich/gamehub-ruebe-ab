import type { BoardEvent } from "../../../shared/board.ts";
import type { Cue } from "./director.ts";

/** What the camera shows: one figure, or nothing but the whole map. */
export type Shot = "MAP" | number;

export interface Situation {
  /** The figure of this player */
  readonly you: number;
  /** Whose turn is to be seen. Nobody has one around a minigame. */
  readonly turn: number | undefined;
  readonly isMapOpen: boolean;
  /** Whether nobody had a turn yet, so that everybody only gets a turf. */
  readonly isOpening: boolean;
  /** Whether this player has to decide something right now. */
  readonly isDeciding: boolean;
  /** The figure this player looks at before choosing it. */
  readonly pointedAt: number | undefined;
  readonly running: readonly Cue[];
}

/** Whether somebody who has the turn does something to this figure. */
function isDraggedAlong(event: BoardEvent, figure: number): boolean {
  switch (event.type) {
    case "SWAPPED":
    case "GLUE_SPILLED":
      return event.other === figure;
    case "DUEL_STARTED":
    case "DUEL_DRAWN":
      return event.opponent === figure;
    case "PAID_OUT":
      // After a stew, the turn is not over yet, but everybody looks at their cash.
      return event.figure === figure;
    case "DUEL_WON":
      return event.winner === figure || event.loser === figure;
    default:
      return false;
  }
}

/** Decides whom the camera follows: whoever has the turn, with few exceptions. */
export function chooseShot(situation: Situation): Shot {
  const { you, turn, running } = situation;
  // The first turfs lie all over the district.
  if (situation.isMapOpen || situation.isOpening) return "MAP";
  if (situation.isDeciding) return situation.pointedAt ?? you;
  // What is left of the turn before must not keep the camera.
  const latest = running.findLast(
    ({ event }) =>
      event.type === "TURN_STARTED" ||
      event.type === "GLUE_SPILLED" ||
      isDraggedAlong(event, you),
  );
  if (latest && isDraggedAlong(latest.event, you)) return you;
  // Everybody wants to see who is hit, and not who throws.
  if (latest?.event.type === "GLUE_SPILLED") return latest.event.other;
  return turn ?? you;
}
