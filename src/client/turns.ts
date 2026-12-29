import type { BoardView } from "../shared/board.ts";

/** Who has the turn after the current one, or nobody before a minigame. */
export function findNextFigure({ order, turn }: BoardView): number | undefined {
  return turn && order[order.indexOf(turn.figure) + 1];
}
