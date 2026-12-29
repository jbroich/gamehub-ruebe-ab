import { countTurfs, type BoardView } from "../../shared/board.ts";

type Holdings = Pick<BoardView, "figures" | "turfs" | "awards">;

/** Where somebody stands, by the rules that also decide in the end. */
export interface Standing {
  readonly figure: number;
  /** Equal ones share the better place. */
  readonly place: number;
  /** Together with the awards, which count as much. */
  readonly turfCount: number;
  readonly giftCount: number;
  readonly cash: number;
}

/** Everybody, the best one first. */
export function listStandings({
  figures,
  turfs,
  awards = [],
}: Holdings): Standing[] {
  const all = figures.map(({ cash }, figure) => {
    const { length: giftCount } = awards.filter((award) =>
      award.figures.includes(figure),
    );
    const turfCount = countTurfs(turfs, figure) + giftCount;
    return { figure, turfCount, giftCount, cash };
  });
  type Holding = (typeof all)[number];
  // Turfs count first, then the bought ones, and then the cash.
  const compare = (one: Holding, other: Holding) =>
    other.turfCount - one.turfCount ||
    one.giftCount - other.giftCount ||
    other.cash - one.cash;
  return all.toSorted(compare).map((own) => ({
    ...own,
    place: 1 + all.filter((other) => compare(own, other) > 0).length,
  }));
}
