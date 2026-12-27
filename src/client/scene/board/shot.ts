import type { BoardEvent, BoardPhase } from "../../../shared/board.ts";
import { type Cue, mainFigureOf } from "./director.ts";

/** What the camera shows: one figure, or nothing but the whole map. */
export type Shot = "MAP" | number;

/** Worth a look, even if it happens to someone else. */
const importantTypes: ReadonlySet<BoardEvent["type"]> = new Set([
  "TURF_CLAIMED",
  "TURF_TAKEN_OVER",
  "SWAPPED",
  "TRAPPED",
  "DUEL_STARTED",
  "DUEL_WON",
  "DUEL_DRAWN",
] satisfies BoardEvent["type"][]);

export interface Situation {
  /** The figure of this player */
  readonly you: number;
  readonly phase: BoardPhase;
  readonly isMapOpen: boolean;
  /** Whether this player has to decide something right now. */
  readonly isDeciding: boolean;
  /** The figure this player looks at before choosing it. */
  readonly pointedAt: number | undefined;
  /** Everybody the others wait for. */
  readonly deciding: readonly number[];
  readonly running: readonly Cue[];
}

/** Whoever loses a turf is not meant: they stand somewhere else. */
function isAbout(event: BoardEvent, figure: number): boolean {
  switch (event.type) {
    case "SWAPPED":
      return event.figure === figure || event.other === figure;
    case "DUEL_STARTED":
    case "DUEL_DRAWN":
      return event.challenger === figure || event.opponent === figure;
    case "DUEL_WON":
      return event.winner === figure || event.loser === figure;
    default:
      return mainFigureOf(event) === figure;
  }
}

/** Decides whom the camera follows. The own figure, unless there is a reason. */
export function chooseShot(situation: Situation): Shot {
  const { you, running, deciding } = situation;
  if (situation.isMapOpen) return "MAP";
  if (situation.isDeciding) return situation.pointedAt ?? you;
  const important = running.findLast(({ event }) =>
    importantTypes.has(event.type),
  );
  if (important) {
    const { event } = important;
    return isAbout(event, you) ? you : (mainFigureOf(event) ?? you);
  }
  // On the pads, one after the other has their turn, and everybody waits.
  const [thinker] = deciding;
  const isWaitingForOne = situation.phase === "PADS" && deciding.length === 1;
  return isWaitingForOne && thinker !== undefined ? thinker : you;
}
