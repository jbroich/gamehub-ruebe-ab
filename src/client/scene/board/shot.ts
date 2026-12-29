import type { BoardEvent } from "../../../shared/board.ts";
import type { Cue, Director } from "./director.ts";
import { cameraReturnMs, itemShownMs, tradeCutMs } from "./timing.ts";

/** A place where something happens while nobody has to be there. */
export interface PadShot {
  readonly pad: number;
}

/** What the camera shows: one figure, a pad, or nothing but the whole map. */
export type Shot = "MAP" | number | PadShot;

export type Clock = Pick<Director, "ageOf" | "timeLeftOf">;

export interface Situation {
  /** The figure of this player */
  readonly you: number;
  /** Whose turn is to be seen. Nobody has one around a minigame. */
  readonly turn: number | undefined;
  readonly isMapOpen: boolean;
  /** Whether nobody had a turn yet, so that everybody only gets a turf. */
  readonly isOpening: boolean;
  /** The pad the camera shows already */
  readonly shownPad?: number | undefined;
  /** Whether this player has to decide something right now. */
  readonly isDeciding: boolean;
  /** The figure this player looks at before choosing it. */
  readonly pointedAt: number | undefined;
  readonly running: readonly Cue[];
  readonly clock: Clock;
}

/** Whether somebody who has the turn does something to this figure. */
function isDraggedAlong(event: BoardEvent, figure: number): boolean {
  switch (event.type) {
    case "SWAPPED":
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

/**
 * First everybody sees who uses an item, then where it works, and the camera is
 * back in time for the dice.
 */
function isAtWork(cue: Cue, clock: Clock): boolean {
  return (
    clock.ageOf(cue) >= itemShownMs && clock.timeLeftOf(cue) > cameraReturnMs
  );
}

/** Decides whom the camera follows: whoever has the turn, with few exceptions. */
export function chooseShot(situation: Situation): Shot {
  const { you, turn, running } = situation;
  if (situation.isMapOpen) return "MAP";
  if (situation.isOpening) {
    // The first turfs lie all over the district, so it goes from one to the next.
    const deal = running.findLast(({ event }) => event.type === "TURF_DEALT");
    if (deal?.event.type === "TURF_DEALT") return { pad: deal.event.pad };
    // Until the server names the next one, it does not go back to the map.
    const { shownPad } = situation;
    return shownPad === undefined ? "MAP" : { pad: shownPad };
  }
  if (situation.isDeciding) return situation.pointedAt ?? you;
  // What is left of the turn before must not keep the camera.
  const latest = running.findLast(
    ({ event }) =>
      event.type === "TURN_STARTED" ||
      event.type === "TURF_LOCKED" ||
      event.type === "GLUE_SPILLED" ||
      event.type === "BET_PLACED" ||
      event.type === "BET_WON" ||
      event.type === "BET_LOST" ||
      event.type === "TURFS_TRADED" ||
      isDraggedAlong(event, you),
  );
  if (latest?.event.type === "TURF_LOCKED") {
    const { figure, pad } = latest.event;
    return isAtWork(latest, situation.clock) ? { pad } : figure;
  }
  if (latest?.event.type === "TURFS_TRADED") {
    const { figure, taken, given } = latest.event;
    if (!isAtWork(latest, situation.clock)) return figure;
    const isTaken = situation.clock.ageOf(latest) < tradeCutMs;
    return { pad: isTaken ? taken : given };
  }
  // Nobody has a turn any more when bets are settled.
  if (latest?.event.type === "BET_WON" || latest?.event.type === "BET_LOST") {
    return latest.event.figure;
  }
  if (
    latest?.event.type === "GLUE_SPILLED" ||
    latest?.event.type === "BET_PLACED"
  ) {
    const { figure, other } = latest.event;
    return isAtWork(latest, situation.clock) ? other : figure;
  }
  if (latest && isDraggedAlong(latest.event, you)) return you;
  return turn ?? you;
}
