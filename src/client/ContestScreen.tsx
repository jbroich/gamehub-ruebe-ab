import type { BoardView } from "../shared/board.ts";
import type { ContestView } from "../shared/contest.ts";
import type { PlayerView } from "../shared/messages.ts";
import { Countdown } from "./Countdown.tsx";
import { nameOf } from "./news.ts";
import { Playground } from "./Playground.tsx";
import { Sheet } from "./Sheet.tsx";

/** TEMPORARY: stands in for every minigame until the first one has a scene. */
export function ContestScreen({
  contest,
  board,
  players,
  receivedAt,
}: {
  contest: ContestView;
  board: BoardView;
  players: PlayerView[];
  receivedAt: number;
}) {
  const names = contest.figures.map((figure) => nameOf(players, figure));
  const own = contest.figures.indexOf(board.you);
  const isDuel = board.game?.kind === "DUEL";
  return (
    <Sheet title={isDuel ? `Duell: ${names.join(" gegen ")}` : "Minispiel!"}>
      {contest.phase === "EXPLAINING" && (
        <p>
          Das richtige Spiel ist noch auf dem Lastwagen. Bis dahin wird
          rumgerannt, und Kresse würfelt aus, wer gewinnt.
        </p>
      )}
      {contest.phase === "COUNTDOWN" && (
        <Countdown remainingMs={contest.remainingMs} receivedAt={receivedAt} />
      )}
      {contest.phase === "PLAYING" &&
        (own >= 0 ? (
          <Playground names={names} figures={contest.figures} own={own} />
        ) : (
          <p>Du guckst zu. Klappe halten und genießen.</p>
        ))}
      {contest.ranking && (
        <ContestRanking ranking={contest.ranking} players={players} />
      )}
    </Sheet>
  );
}

function ContestRanking({
  ranking,
  players,
}: {
  ranking: NonNullable<ContestView["ranking"]>;
  players: PlayerView[];
}) {
  const places = ranking.flatMap((group, position) => {
    const better = ranking.slice(0, position).flat().length;
    return group.map((figure) => ({ figure, place: better + 1 }));
  });
  return (
    <ol className="gang">
      {places.map(({ figure, place }) => (
        <li key={figure}>
          <b>
            {place}. {nameOf(players, figure)}
          </b>
        </li>
      ))}
    </ol>
  );
}
