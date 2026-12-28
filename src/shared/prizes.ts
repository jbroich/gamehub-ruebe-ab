import { rules, type GameRequest } from "./board.ts";

/** The figures from best to worst. Those who are equal share a group. */
export type Ranking = readonly (readonly number[])[];

/**
 * Equal figures share the better place, the places behind it stay empty. Teams
 * are first or second, no matter how many figures they have.
 */
export function placementsIn(
  ranking: Ranking,
  hasTeams: boolean,
): Map<number, number> {
  const placements = new Map<number, number>();
  for (const [index, group] of ranking.entries()) {
    const placement = hasTeams ? index + 1 : placements.size + 1;
    for (const figure of group) placements.set(figure, placement);
  }
  return placements;
}

/** What the first place gets, the second one and so on. */
function findPayouts(
  placements: Map<number, number>,
  hasTeams: boolean,
): readonly number[] {
  if (!hasTeams) {
    return rules.payouts.find(({ length }) => length === placements.size) ?? [];
  }
  const { winner, loser } = rules.teamPayouts;
  const isDraw = [...placements.values()].every((placement) => placement === 1);
  return isDraw ? [(winner + loser) / 2] : [winner, loser];
}

/**
 * What everybody gets for a game, by the number of the figure. Whoever loses a
 * duel pays, so that is less than nothing.
 */
export function findPrizes(
  kind: GameRequest["kind"],
  ranking: Ranking,
  hasTeams: boolean,
): Map<number, number> {
  const placements = placementsIn(ranking, hasTeams);
  if (kind === "DUEL") {
    const stake = ranking.length > 1 ? rules.duelStake : 0;
    return new Map(
      Array.from(placements, ([figure, placement]) => [
        figure,
        placement === 1 ? stake : -stake,
      ]),
    );
  }
  const payouts = findPayouts(placements, hasTeams);
  return new Map(
    Array.from(placements, ([figure, placement]) => [
      figure,
      payouts[placement - 1] ?? 0,
    ]),
  );
}

/**
 * Nobody can lose more in a duel than they have, and nobody wins more than that.
 * @param findCash What somebody has, by their place in the list.
 */
export function limitPrizes(
  prizes: readonly number[],
  findCash: (position: number) => number,
): readonly number[] {
  const loser = prizes.findIndex((prize) => prize < 0);
  if (loser < 0) return prizes;
  const most = findCash(loser);
  return prizes.map((prize) =>
    prize < 0 ? 0 - Math.min(-prize, most) : Math.min(prize, most),
  );
}
