import type { Ranking } from "../../../shared/prizes.ts";

/** All that is said about a round that does not count, before the next one. */
export function PracticeEnd({
  ranking = [],
  you,
}: {
  ranking: Ranking | undefined;
  you: number;
}) {
  return (
    <p className="practice-end" role="status">
      <b>{judgePractice(ranking, you)}</b>
      <span>Zählt nicht. Gleich noch mal.</span>
    </p>
  );
}

export function judgePractice(ranking: Ranking, you: number): string {
  if (ranking.length < 2) return "Unentschieden.";
  return ranking[0]?.includes(you) ? "Gewonnen!" : "Verloren.";
}
