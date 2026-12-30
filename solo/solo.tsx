import "@fontsource/londrina-solid/latin-400.css";
import "@fontsource/londrina-solid/latin-900.css";
import "@fontsource-variable/outfit";
import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../src/client/App.tsx";
import type { Screen } from "../src/client/connection.ts";
import { ConnectionContext } from "../src/client/connectionContext.ts";
import { SoundControl } from "../src/client/SoundControl.tsx";
import { startFullScreen } from "../src/client/touch/page-full-screen.ts";
import { markInput } from "../src/client/touch/use-touch.ts";
import "../src/client/style.css";
import "../src/client/hud.css";
import "../src/client/touch/phone.css";
import { usualFigureCounts } from "./figure-counts.ts";
import { LocalServer } from "./local-server.ts";
import { Practice } from "./practice.tsx";
import "./solo.css";

/** The whole game in one page, for a single person against bots. */
function Solo() {
  // `npm run build:solo -- --mode practice` starts with the minigames.
  const [isPracticing, setPracticing] = useState(
    import.meta.env.MODE === "practice",
  );
  return isPracticing ? (
    <>
      <Practice leave={() => setPracticing(false)} />
      <SoundControl />
    </>
  ) : (
    <WholeGame practice={() => setPracticing(true)} />
  );
}

function WholeGame({ practice }: { practice: () => void }) {
  const [figureCount, setFigureCount] = useState(4);
  const [game, setGame] = useState(0);
  const [running, setRunning] = useState<{
    server: LocalServer;
    screen: Screen;
  }>();

  useEffect(() => {
    let server: LocalServer | undefined;
    let first: Screen | undefined;
    const show = (screen: Screen) => {
      // The first view comes before the constructor is done.
      if (server) setRunning({ server, screen });
      else first = screen;
    };
    server = new LocalServer(figureCount, show);
    if (first) setRunning({ server, screen: first });
    return () => server.stop();
  }, [figureCount, game]);

  const restart = useCallback((event: React.MouseEvent) => {
    // The way to the lobby leads to a new game, because there is no lobby.
    if (!(event.target as Element).closest("a.button")) return;
    event.preventDefault();
    setGame((before) => before + 1);
  }, []);

  if (!running) return null;
  const { server, screen } = running;
  const isWaiting =
    screen.name === "GAME" && screen.view.phase.name === "WAITING";
  return (
    <div className="solo" onClickCapture={restart}>
      <ConnectionContext value={server}>
        <App
          key={game}
          screen={screen}
          send={(message) => server.send(message)}
        />
      </ConnectionContext>
      {isWaiting && (
        <p className="solo-choice">
          Solo gegen Bots:{" "}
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
          <button type="button" onClick={practice}>
            Einzelne Minispiele
          </button>
        </p>
      )}
    </div>
  );
}

markInput();
startFullScreen();
createRoot(document.getElementById("root") as HTMLElement).render(<Solo />);
