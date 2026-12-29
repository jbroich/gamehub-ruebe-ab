import type { BoardEvent } from "../shared/board.ts";
import type { PlayerView } from "../shared/messages.ts";
import { describeNews } from "./news.ts";

const visibleLines = 2;

/**
 * The latest events, one line each. Only for ears, and for whoever sees no
 * scene: everybody else has the announcement for what happens right now.
 */
export function News({
  events,
  players,
}: {
  events: readonly BoardEvent[];
  players: PlayerView[];
}) {
  const lines = describeNews(events, players);
  const skipped = Math.max(0, lines.length - visibleLines);
  return (
    <div role="log" aria-label="Neuigkeiten">
      {lines.slice(skipped).map((line, position) => (
        // Every line keeps its number, so that only new ones are read out.
        <p key={skipped + position}>{line}</p>
      ))}
    </div>
  );
}
