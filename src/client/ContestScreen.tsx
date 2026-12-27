import { useContext, type ComponentType } from "react";
import type { BoardView } from "../shared/board.ts";
import type { ContestView } from "../shared/contest.ts";
import { gang } from "../shared/gang.ts";
import type { PlayerView } from "../shared/messages.ts";
import type { Connection } from "./connection.ts";
import { ConnectionContext } from "./connectionContext.ts";
import { ShredderPreview } from "./minigames/ShredderPreview.tsx";
import { nameOf } from "./news.ts";
import { Sheet } from "./Sheet.tsx";

/** What every minigame gets to show itself. */
export interface MinigameProps {
  contest: ContestView;
  /** When the view arrived, to count down from there. */
  receivedAt: number;
  /** By the number of the figure. */
  names: readonly string[];
  /** The figure of this player. If it does not take part, the player watches. */
  you: number;
  connection: Pick<Connection, "send" | "onSnapshot">;
}

/** A new minigame needs one more line here, and nothing else in the browser. */
const minigames: Record<
  string,
  { title: string; Game: ComponentType<MinigameProps> }
> = {
  shredder: { title: "Häcksler", Game: ShredderPreview },
};

/** Shows the minigame or duel the board waits for. */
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
  const connection = useContext(ConnectionContext);
  const minigame = minigames[contest.game];
  if (!connection || !minigame) return null;
  const { title, Game } = minigame;
  const names = gang.map((_, figure) => nameOf(players, figure));
  const opponents = contest.figures.map((figure) => names[figure]);
  const isDuel = board.game?.kind === "DUEL";
  return (
    <Sheet title={isDuel ? `Duell: ${opponents.join(" gegen ")}` : title}>
      <Game
        contest={contest}
        receivedAt={receivedAt}
        names={names}
        you={board.you}
        connection={connection}
      />
    </Sheet>
  );
}
