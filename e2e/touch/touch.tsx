// A game without a picture: only what lies below the thumbs, and what a game
// would read from it.

import { createRoot } from "react-dom/client";
import { Keys } from "../../src/client/keyboard.ts";
import { minigames } from "../../src/client/minigames/list.ts";
import "../../src/client/style.css";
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

const id = new URLSearchParams(location.search).get("game") ?? "";
const keys = new Keys();
window.readInput = () => keys.read();
markInput();
startFullScreen();
createRoot(document.querySelector("#root") as HTMLElement).render(
  <main className="minigame" data-phase="PLAYING">
    <TouchControls helps={minigames[id]?.keys ?? []} keys={keys} />
  </main>,
);
