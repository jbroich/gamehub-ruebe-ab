import type { BoardEvent, BoardView, Choice } from "../shared/board.ts";
import type { ClientMessage, PlayerView } from "../shared/messages.ts";
import { DecisionPanel } from "./DecisionPanel.tsx";
import { News } from "./News.tsx";
import { nameOf } from "./news.ts";
import { Standings } from "./Standings.tsx";

/** Everything that lies on top of the board. Leaves the middle to the scene. */
export function BoardScreen({
  board,
  players,
  events,
  receivedAt,
  send,
}: {
  board: BoardView;
  players: PlayerView[];
  events: readonly BoardEvent[];
  receivedAt: number;
  send: (message: ClientMessage) => void;
}) {
  const { decision, round, you } = board;
  return (
    <main className="hud">
      <Standings board={board} players={players} />
      <div className="foot">
        <News events={events} players={players} />
        {decision ? (
          <DecisionPanel
            key={`${round} ${decision.kind} ${board.figures[you]?.pad}`}
            decision={decision}
            board={board}
            players={players}
            receivedAt={receivedAt}
            choose={(choice: Choice) =>
              send({ type: "DECIDE", kind: decision.kind, choice })
            }
          />
        ) : (
          <Waiting board={board} players={players} />
        )}
      </div>
    </main>
  );
}

function Waiting({
  board,
  players,
}: {
  board: BoardView;
  players: PlayerView[];
}) {
  const names = board.figures.flatMap(({ deciding }, figure) =>
    deciding ? nameOf(players, figure) : [],
  );
  if (names.length === 0) return null;
  const list = new Intl.ListFormat("de").format(names);
  return (
    <p className="panel">
      {list} {names.length === 1 ? "grübelt" : "grübeln"} noch …
    </p>
  );
}
