import {
  findSchedule,
  type Shelf,
  type Solution,
  stocktaking,
  type StocktakingDetails,
  type StockRound,
} from "../../../shared/minigames/stocktaking.ts";

/** What the shelf looks like at one moment. */
export interface ShelfView {
  /** From 0, the shutter is down, to 1. */
  readonly openShare: number;
  /** Missing as long as nobody can see it. */
  readonly shelf?: Shelf;
}

/**
 * What this page knows about the shelf. The server already closes the shutter
 * while this page still shows it a bit open, so the page has to keep the goods
 * until it is down here as well. Then it forgets them.
 */
export class Stock {
  #details: StocktakingDetails;
  #before: { round: number; shelf: Shelf } | undefined;
  #after: { round: number; shelf: Shelf } | undefined;

  constructor(details: StocktakingDetails) {
    this.#details = details;
    this.update(details);
  }

  get round(): StockRound {
    return this.#details.round;
  }

  /**
   * The points somebody has. The server counts them a moment before this page
   * shows that the time is over, and nobody may know the end before.
   */
  scoreAt(position: number, seenStep: number): number {
    const score = this.#details.scores[position] ?? 0;
    const { solution } = this.#details;
    if (!solution || this.solutionAt(seenStep)) return score;
    return score - (solution.points[position] ?? 0);
  }

  /** Not before this page shows that the time is over. */
  solutionAt(seenStep: number): Solution | undefined {
    const { endsAt } = findSchedule(this.round);
    return seenStep >= endsAt ? this.#details.solution : undefined;
  }

  update(details: StocktakingDetails): void {
    this.#details = details;
    const { before, after, round } = details;
    if (before) this.#before = { round: round.number, shelf: before };
    if (after) this.#after = { round: round.number, shelf: after };
  }

  viewAt(seenStep: number): ShelfView {
    const { round } = this;
    const { closesAt, closedAt, reopensAt, leavesAt } = findSchedule(round);
    const moved = (from: number) =>
      Math.min(1, Math.max(0, (seenStep - from) / stocktaking.shutterSteps));
    if (seenStep >= closedAt) this.#before = undefined;
    if (seenStep < closedAt) {
      const openShare = moved(round.startsAt) - moved(closesAt);
      return view(openShare, round, this.#before);
    }
    const openShare = moved(reopensAt) - moved(leavesAt);
    return view(openShare, round, this.#after);
  }
}

function view(
  openShare: number,
  { number }: StockRound,
  known: { round: number; shelf: Shelf } | undefined,
): ShelfView {
  const isVisible = openShare > 0 && known?.round === number;
  return { openShare, ...(isVisible && { shelf: known.shelf }) };
}
