import { useEffect, useMemo, useState } from "react";
import { HostContext } from "../src/client/host/HostContext.ts";
import { Script } from "../src/client/host/script.ts";
import { useContestNumber } from "../src/client/minigames/frame/use-play.ts";
import { MinigameScreen } from "../src/client/minigames/frame/MinigameScreen.tsx";
import { minigames as looks } from "../src/client/minigames/list.ts";
import type { Minigame as Look } from "../src/client/minigames/minigame.ts";
import { minigames } from "../src/server/minigames/list.ts";
import { useVolumes } from "../src/client/sound/use-sounds.ts";
import type {
  Minigame,
  MinigameKind,
} from "../src/server/minigames/minigame.ts";
import { gang } from "../src/shared/gang.ts";
import {
  ownFigure,
  PracticeServer,
  type PracticeView,
} from "./practice-server.ts";
import { usualFigureCounts } from "./figure-counts.ts";
import "./practice.css";

const kinds: Record<MinigameKind, string> = {
  EVERYONE: "Alle gegen alle",
  EVEN_TEAMS: "Zwei gleich große Teams",
  UNEVEN_TEAMS: "Wenige gegen viele",
  DUEL: "Duell",
};

/** Every minigame on its own, for whoever wants to try or to practice it. */
export function Practice({ leave }: { leave: () => void }) {
  const [figureCount, setFigureCount] = useState(4);
  const [game, setGame] = useState<Minigame>();
  if (game) {
    return (
      <Rounds
        key={`${game.id} ${figureCount}`}
        game={game}
        figureCount={game.kind === "DUEL" ? 2 : figureCount}
        leave={() => setGame(undefined)}
      />
    );
  }
  return (
    <main className="practice">
      <h1>Einzelne Minispiele</h1>
      <p>Du gegen Bots, so oft du willst. Kohle gibt’s dafür keine.</p>
      <div className="practice-counts" role="group" aria-label="Wie viele?">
        {usualFigureCounts.map((count) => (
          <button
            key={count}
            type="button"
            aria-pressed={count === figureCount}
            onClick={() => setFigureCount(count)}
          >
            {count} Figuren
          </button>
        ))}
        <button type="button" className="practice-leave" onClick={leave}>
          Zur ganzen Partie
        </button>
      </div>
      <ul>
        {minigames.map((one) => {
          const look = looks[one.id];
          if (!look) return null;
          return (
            <li key={one.id}>
              <button type="button" onClick={() => setGame(one)}>
                <strong>{look.title}</strong>
                <span>{look.motto}</span>
                <small>{kinds[one.kind]}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

function Rounds({
  game,
  figureCount,
  leave,
}: {
  game: Minigame;
  figureCount: number;
  leave: () => void;
}) {
  const [running, setRunning] = useState<{
    server: PracticeServer;
    shown: PracticeView;
  }>();
  useEffect(() => {
    const server = new PracticeServer(game, figureCount, (shown) =>
      setRunning({ server, shown }),
    );
    return () => server.stop();
  }, [game, figureCount]);
  const look = looks[game.id];
  if (!running || !look) return null;
  const { server, shown } = running;
  return (
    <>
      <Round look={look} server={server} {...shown} />
      <p className="practice-bar">
        <button type="button" onClick={leave}>
          Andere Spiele
        </button>
      </p>
    </>
  );
}

function Round({
  look,
  server,
  view,
  receivedAt,
}: PracticeView & { look: Look; server: PracticeServer }) {
  const number = useContestNumber(view);
  const { isHostQuiet } = useVolumes();
  // By figure, because everybody stands somewhere else in every round.
  const names = view.figures.map((_, figure) =>
    figure === ownFigure ? "Boss" : (gang[figure]?.name ?? ""),
  );
  const script = useHostOf(names.join("\n"), number);
  return (
    <HostContext value={isHostQuiet ? undefined : script}>
      <MinigameScreen
        key={number}
        minigame={look}
        contest={view}
        receivedAt={receivedAt}
        contenders={view.figures.map((figure) => ({
          figure,
          name: names[figure] ?? "",
          character: figure,
        }))}
        you={ownFigure}
        connection={server}
      />
    </HostContext>
  );
}

/** Without a board, Kresse only knows how many games there were before. */
function useHostOf(names: string, number: number): Script {
  return useMemo(() => {
    const script = new Script({ names: names.split("\n"), rounds: 0 });
    for (let game = 0; game <= number; game++) {
      script.follow({ type: "MINIGAME_STARTED" });
    }
    return script;
  }, [names, number]);
}
