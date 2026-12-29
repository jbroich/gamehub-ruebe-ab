import type {
  AwardView,
  PlaceView,
  ShowEvent,
  Tally,
} from "../shared/board.ts";

/** Everybody with the same placement together, the best ones first. */
export function groupByPlacement(placements: readonly number[]): PlaceView[] {
  return [...new Set(placements)]
    .toSorted((one, other) => one - other)
    .map((placement) => ({
      placement,
      figures: [...placements.keys()].filter(
        (figure) => placements[figure] === placement,
      ),
    }));
}

/**
 * Everything that happens after the last round, step by step: the awards, and
 * then the places from the last one up to the winner.
 * @param awards In the order in which they are handed out.
 * @param tallies By the number of the figure, like the placements.
 */
export function planShow({
  awards,
  tallies,
  placements,
}: {
  awards: readonly AwardView[];
  tallies: readonly Tally[];
  placements: readonly number[];
}): ShowEvent[] {
  const [winners, second, ...others] = groupByPlacement(placements);
  if (!winners) return [];
  // With two winners, nobody else is needed to keep it exciting until the end.
  const isShared = winners.figures.length > 1;
  const isDuel = second !== undefined && !isShared;
  const settled = isDuel || !second ? others : [second, ...others];
  const finalists = isDuel
    ? [...winners.figures, ...second.figures].toSorted((a, b) => a - b)
    : winners.figures;
  return [
    { type: "SHOW_STARTED" },
    ...(awards.length === 0
      ? [{ type: "AWARDS_MISSING" } as const]
      : awards.flatMap(({ award, figures, count }) => [
          { type: "AWARD_ANNOUNCED", award } as const,
          {
            type: "AWARD_COUNTED",
            award,
            counts: tallies.map((tally) => tally[award]),
          } as const,
          { type: "AWARD_GIVEN", award, figures, count } as const,
        ])),
    { type: "RECKONING_STARTED" },
    ...settled
      .toReversed()
      .map((place) => ({ type: "PLACE_REVEALED", ...place }) as const),
    { type: "DECIDER_STARTED", figures: finalists },
    { type: "WINNER_REVEALED", figures: winners.figures },
  ];
}
