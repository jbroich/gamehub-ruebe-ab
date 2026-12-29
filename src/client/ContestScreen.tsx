import { useCallback, useContext, useEffect, useState } from "react";
import type { BoardView } from "../shared/board.ts";
import type { ContestView } from "../shared/contest.ts";
import type { PlayerView } from "../shared/messages.ts";
import { characterOf } from "./characters.ts";
import { ConnectionContext } from "./connectionContext.ts";
import {
  MinigameScreen,
  type MinigameScreenProps,
} from "./minigames/frame/MinigameScreen.tsx";
import { useContestNumber } from "./minigames/frame/use-play.ts";
import { minigames } from "./minigames/list.ts";
import { nameOf } from "./news.ts";
import { useKit } from "./practice/load-kit.ts";
import { choose } from "./sound/effects/house.ts";
import { pageSound } from "./sound/page-sound.ts";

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
    cash: board.figures[figure]?.cash,
  }));
  return (
    <OpenContest
      key={number}
      minigame={minigame}
      contest={contest}
      receivedAt={receivedAt}
      contenders={contenders}
      you={board.you}
      connection={connection}
    />
  );
}

/**
 * The contest itself, or the practice as long as it is explained. Only one of
 * them is on the page, so there is never a second scene or a second sound.
 */
function OpenContest(props: MinigameScreenProps) {
  const { contest, receivedAt, contenders, you, connection } = props;
  const isKnownToPractice = contest.practicing?.includes(you) ?? false;
  // Whoever reloads the page in the middle of it goes on.
  const [isWanted, setIsWanted] = useState(isKnownToPractice);
  const [hasFailed, setHasFailed] = useState(false);
  const isExplaining = contest.phase === "EXPLAINING";
  const isPracticing = isWanted && isExplaining;

  const leave = useCallback(() => {
    setIsWanted(false);
    connection.send({ type: "PRACTICE", isPracticing: false });
  }, [connection]);
  const giveUp = useCallback(() => {
    setHasFailed(true);
    leave();
  }, [leave]);
  const kit = useKit(isPracticing, giveUp);
  // Also again if the message got lost together with the connection.
  useEffect(() => {
    if (!isPracticing || isKnownToPractice) return;
    connection.send({ type: "PRACTICE", isPracticing: true });
  }, [connection, isPracticing, isKnownToPractice, contest]);

  if (kit) {
    return (
      <kit.ContestPractice
        contest={contest}
        receivedAt={receivedAt}
        contenders={contenders}
        you={you}
        confirm={() => {
          pageSound.mixer.play(choose);
          connection.send({ type: "READY" });
        }}
        leave={leave}
      />
    );
  }
  return (
    <>
      <MinigameScreen
        {...props}
        offer={{
          state: isPracticing ? "LOADING" : hasFailed ? "BROKEN" : "OPEN",
          accept: () => {
            setHasFailed(false);
            setIsWanted(true);
          },
        }}
      />
      {isWanted && !isExplaining && (
        <p className="practice-over" role="status">
          Jetzt zählt’s!
        </p>
      )}
    </>
  );
}
