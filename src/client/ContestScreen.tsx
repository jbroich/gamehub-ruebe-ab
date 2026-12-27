import { useContext } from "react";
import type { BoardView } from "../shared/board.ts";
import type { ContestView } from "../shared/contest.ts";
import type { PlayerView } from "../shared/messages.ts";
import { characterOf } from "./characters.ts";
import { ConnectionContext } from "./connectionContext.ts";
import { MinigameScreen } from "./minigames/frame/MinigameScreen.tsx";
import { useContestNumber } from "./minigames/frame/use-play.ts";
import { minigames } from "./minigames/list.ts";
import { nameOf } from "./news.ts";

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
  const number = useContestNumber(contest);
  const minigame = minigames[contest.game];
  if (!connection || !minigame) return null;
  const contenders = contest.figures.map((figure) => ({
    figure,
    name: nameOf(players, figure),
    character: characterOf(players, figure),
  }));
  const opponents = contenders.map(({ name }) => name).join(" gegen ");
  const isDuel = board.game?.kind === "DUEL";
  return (
    <MinigameScreen
      key={number}
      minigame={minigame}
      contest={contest}
      heading={isDuel ? `Duell: ${opponents}` : minigame.title}
      receivedAt={receivedAt}
      contenders={contenders}
      you={board.you}
      connection={connection}
    />
  );
}
