import type { ReactNode } from "react";
import type { BoardEvent } from "../shared/board.ts";
import type { PlayerView } from "../shared/messages.ts";
import { describeNews } from "./news.ts";

const visibleLines = 2;

/** The latest events, one line each. */
export function News({
  events,
  players,
  children,
}: {
  events: readonly BoardEvent[];
  players: PlayerView[];
  /** Whatever hangs below. */
  children?: ReactNode;
}) {
  const lines = describeNews(events, players);
  const skipped = Math.max(0, lines.length - visibleLines);
  return (
    <div className="news">
      <div role="log" aria-label="Neuigkeiten">
        {lines.slice(skipped).map((line, position) => (
          // Every line keeps its number, so that only new ones are read out.
          <p key={skipped + position}>{line}</p>
        ))}
      </div>
      {children}
    </div>
  );
}
