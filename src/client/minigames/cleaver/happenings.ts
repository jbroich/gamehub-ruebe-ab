import { type Board, isSliced } from "../../../shared/minigames/cleaver.ts";
import type { Happening } from "../minigame.ts";
import type { Moment } from "../moment.ts";

/**
 * Pages know at once what happens to a pawn, but only the server counts. So
 * whoever has brought something home is told together with their point.
 */
export function createHappeningFinder(
  board: Board,
): (moment: Moment, before: Moment) => readonly Happening[] {
  let { flags } = board.details;
  let toldBlow = board.details.blows.at(-1)?.step ?? 0;
  let arrived: number[] = [];

  return ({ pawns, phase }, before) => {
    const { details, plan } = board;
    const happenings: Happening[] = [];
    pawns.forEach((pawn, position) => {
      const last = before.pawns[position];
      if (!last || board.isLeader(position)) return;
      if (isSliced(pawn) && !isSliced(last)) {
        happenings.push({ kind: "HIT", position, text: "Zack!" });
      } else if (pawn.loot && !last.loot) {
        happenings.push({ kind: "TAKE", position });
      } else if (last.loot && !pawn.loot && pawn.x <= plan.homeX + 0.5) {
        arrived.push(position);
      }
    });
    const blows = details.blows.filter(({ step }) => step > toldBlow);
    toldBlow = details.blows.at(-1)?.step ?? toldBlow;
    for (const { by, hits } of blows) {
      if (hits.length > 0) happenings.push({ kind: "BRING", position: by });
    }
    const count = details.flags - flags;
    flags = details.flags;
    if (count > 0) {
      for (const position of arrived) {
        happenings.push({ kind: "BRING", position });
      }
      arrived = [];
    }
    return phase === "PLAYING" ? happenings : [];
  };
}
