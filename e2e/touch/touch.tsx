// What a phone shows, without a server and without a scene: the pages with the
// most text, or what lies below the thumbs and what a game would read from it.

import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Keys } from "../../src/client/keyboard.ts";
import { minigames } from "../../src/client/minigames/list.ts";
import { Intro } from "../../src/client/Intro.tsx";
import { WaitingRoom } from "../../src/client/WaitingRoom.tsx";
import type { PlayerView } from "../../src/shared/messages.ts";
import "@fontsource/londrina-solid/latin-400.css";
import "@fontsource/londrina-solid/latin-900.css";
import "@fontsource-variable/outfit";
import "../../src/client/style.css";
import "../../src/client/hud.css";
import "../../src/client/minigames/frame/minigame.css";
import "../../src/client/touch/phone.css";
import { startFullScreen } from "../../src/client/touch/page-full-screen.ts";
import { TouchControls } from "../../src/client/touch/TouchControls.tsx";
import { markInput } from "../../src/client/touch/use-touch.ts";
import type { Input } from "../../src/shared/movement.ts";

declare global {
  interface Window {
    /** What the game would get for its next step. */
    readInput: () => Input;
  }
}

const query = new URLSearchParams(location.search);
const keys = new Keys();
window.readInput = () => keys.read();
markInput();
startFullScreen();

const players: PlayerView[] = Array.from({ length: 6 }, (_, figure) => ({
  name: ["Mia", "Jonas", "Lena", "Maximiliane", "Ben", "Emma"][figure] ?? "",
  bot: false,
  host: figure === 0,
  you: figure === 0,
  joined: true,
  present: true,
  figure,
  character: figure,
}));
const send = () => {};

function findScreen(): ReactNode {
  switch (query.get("screen")) {
    case "waiting":
      return (
        <WaitingRoom
          phase={{
            name: "WAITING",
            rounds: 8,
            tempo: "EASY",
            canStart: true,
            inCharge: true,
          }}
          players={players}
          send={send}
        />
      );
    case "intro":
      return (
        <Intro
          intro={{ remainingMs: 30_000, unready: [0, 1] }}
          you={0}
          players={players}
          receivedAt={performance.now()}
          show={undefined}
          send={send}
        />
      );
    default: {
      const helps = minigames[query.get("game") ?? ""]?.keys ?? [];
      return (
        <main className="minigame" data-phase="PLAYING">
          <TouchControls helps={helps} keys={keys} />
        </main>
      );
    }
  }
}
createRoot(document.querySelector("#root") as HTMLElement).render(findScreen());
