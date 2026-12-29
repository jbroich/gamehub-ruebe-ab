import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Minigame } from "../../server/minigames/minigame.ts";
import type { Contender } from "../minigames/contender.ts";
import { MinigameScreen } from "../minigames/frame/MinigameScreen.tsx";
import { useContestNumber } from "../minigames/frame/use-play.ts";
import { minigames as looks } from "../minigames/list.ts";
import {
  PracticeServer,
  type PracticeOptions,
  type PracticeView,
} from "./practice-server.ts";
import "./practice.css";

/** One round after the other that does not count, for as long as it is open. */
export function PracticeGame({
  game,
  contenders,
  own,
  isOrderFixed = false,
  explains,
  onAbandoned,
  children,
}: Pick<PracticeOptions, "own" | "isOrderFixed" | "explains"> & {
  game: Minigame;
  /** Must not change as long as the same game is practiced. */
  contenders: readonly Contender[];
  onAbandoned?: () => void;
  /** Whatever matters outside of the practice. */
  children: ReactNode;
}) {
  const [running, setRunning] = useState<{
    server: PracticeServer;
    shown: PracticeView;
  }>();
  const latest = useRef({ onAbandoned });
  useEffect(() => {
    latest.current = { onAbandoned };
  });
  // Something new about the players must not begin the round again.
  const [figures] = useState(() => contenders.map(({ figure }) => figure));
  useEffect(() => {
    const server = new PracticeServer({
      game,
      figures,
      own,
      isOrderFixed,
      explains,
      show: (shown) => setRunning({ server, shown }),
      onAbandoned: () => latest.current.onAbandoned?.(),
    });
    return () => server.stop();
  }, [game, figures, own, isOrderFixed, explains]);
  const isExplaining = running?.shown.view.phase === "EXPLAINING";
  return (
    <>
      {running && (
        <Round
          server={running.server}
          {...running.shown}
          contenders={contenders}
          own={own}
        />
      )}
      <div className="practice-tape" aria-hidden="true" />
      {!isExplaining && (
        <p className="practice-mark">
          <b>Übung</b> <span>Zählt nicht</span>
        </p>
      )}
      <aside className="practice-bar" data-lesson={isExplaining || undefined}>
        {children}
      </aside>
    </>
  );
}

function Round({
  server,
  view,
  receivedAt,
  contenders,
  own,
}: PracticeView & {
  server: PracticeServer;
  contenders: readonly Contender[];
  own: number;
}) {
  const number = useContestNumber(view);
  const minigame = looks[view.game];
  if (!minigame) return null;
  return (
    <MinigameScreen
      key={number}
      minigame={minigame}
      contest={view}
      receivedAt={receivedAt}
      contenders={view.figures.flatMap(
        (figure) => contenders.find((one) => one.figure === figure) ?? [],
      )}
      you={own}
      connection={server}
      isPractice
    />
  );
}
