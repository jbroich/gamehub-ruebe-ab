/**
 * Everything before a minigame, with the practice and the waiting room, but
 * without the hub, the board and the network. Open it with `npx vite e2e/scene`
 * at `/practice.html`. What it understands in its address:
 *
 *     game=shredder  which one, as on the server
 *     waiting        the waiting room instead, until a test starts the game
 *     practicing     as after a reload in the middle of the practice
 *
 * Nobody gets ready by themselves, and the time to read only passes when a test
 * calls `practice.pass`.
 */
import { StrictMode, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/londrina-solid/latin-400.css";
import "@fontsource/londrina-solid/latin-900.css";
import "@fontsource-variable/outfit";
import "../../src/client/style.css";
import "../../src/client/hud.css";
import { ConnectionContext } from "../../src/client/connectionContext.ts";
import { ContestScreen } from "../../src/client/ContestScreen.tsx";
import { SoundControl } from "../../src/client/SoundControl.tsx";
import { WaitingRoom } from "../../src/client/WaitingRoom.tsx";
import { Board } from "../../src/server/board.ts";
import { minigames } from "../../src/server/minigames/list.ts";
import { createContestStarter } from "../../src/server/minigames/starter.ts";
import type { Controls } from "../../src/server/room.ts";
import type {
  ClientMessage,
  PlayerView,
  Snapshot,
} from "../../src/shared/messages.ts";
import type { ContestView } from "../../src/shared/contest.ts";
import { createRandom } from "../../src/shared/random.ts";

declare global {
  interface Window {
    practice: {
      /** What the others do. */
      send: (figure: number, message: ClientMessage) => void;
      /** Lets time pass for whoever reads or practices. */
      pass: (milliseconds: number) => void;
      /** Everything but the inputs that the page has sent. */
      sent: readonly ClientMessage[];
      /** What the real game tells the page right now. */
      view: () => ContestView;
    };
  }
}

const query = new URLSearchParams(location.search);
const games = minigames.filter(
  ({ id }) => id === (query.get("game") ?? "shredder"),
);
const isDuel = games[0]?.kind === "DUEL";
const you = 1;
const names = ["Mia", "Jonas", "Lena", "Splitter"];
const figures = isDuel ? [0, 1] : [0, 1, 2, 3];
const players = names.map((name, figure): PlayerView => ({
  name,
  bot: figure === 3,
  host: figure === 0,
  you: figure === you,
  joined: true,
  present: true,
  figure,
  character: figure,
}));
const random = createRandom(2);
const board = new Board({ figureCount: 4, rounds: 5, random, now: 0 });
let isWaiting = query.has("waiting");
/** The clock of the server. Stands still while everybody reads. */
let now = 0;
let latest = performance.now();
const contest = createContestStarter({ games })({
  request: { kind: isDuel ? "DUEL" : "MINIGAME", figures },
  contestants: figures.map((figure) => ({
    figure,
    playerId: figure === 3 ? undefined : `player-${figure}`,
  })),
  random,
  now,
});
if (query.has("practicing")) contest.setPracticing?.(you, true);

const listeners = new Set<() => void>();
const sent: ClientMessage[] = [];
let place: Controls | undefined;
let showSnapshot: ((snapshot: Snapshot) => void) | undefined;
let shown = { view: contest.view, isWaiting, receivedAt: latest };

function show(): void {
  shown = { view: contest.view, isWaiting, receivedAt: performance.now() };
  for (const listener of listeners) listener();
}

function receive(figure: number, message: ClientMessage): void {
  if (message.type === "INPUT") {
    if (figure === you) place?.receive(message);
    return;
  }
  if (message.type === "START") isWaiting = false;
  if (message.type === "READY") contest.setReady?.(figure);
  if (message.type === "PRACTICE") {
    contest.setPracticing?.(figure, message.isPracticing);
  }
  contest.advance(now);
  show();
}

const connection = {
  send(message: ClientMessage) {
    if (message.type !== "INPUT") sent.push(message);
    receive(you, message);
  },
  onSnapshot(listener: (snapshot: Snapshot) => void) {
    showSnapshot = listener;
    return () => {
      if (showSnapshot === listener) showSnapshot = undefined;
    };
  },
};

setInterval(() => {
  const time = performance.now();
  if (contest.room) now += time - latest;
  latest = time;
  const { phase } = contest.view;
  contest.advance(now);
  if (contest.view.phase !== phase) show();
  if (!contest.room) return;
  place ??= contest.room.open(`player-${you}`);
  const snapshot = place.takeSnapshot();
  if (snapshot) showSnapshot?.(snapshot);
}, 10);

window.practice = {
  send: receive,
  sent,
  pass(milliseconds) {
    contest.advance((now += milliseconds));
    show();
  },
  view: () => contest.view,
};

function Page() {
  const { view, isWaiting, receivedAt } = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => shown,
  );
  if (isWaiting) {
    return (
      <WaitingRoom
        phase={{
          name: "WAITING",
          tempo: "EASY",
          rounds: 8,
          canStart: false,
          inCharge: false,
        }}
        players={players}
        send={connection.send}
      />
    );
  }
  return (
    <ContestScreen
      contest={{ ...view, privateDetails: contest.privateDetailsFor?.(you) }}
      board={board.viewFor(you)}
      players={players}
      receivedAt={receivedAt}
    />
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <ConnectionContext value={connection}>
      <Page />
      <SoundControl />
    </ConnectionContext>
  </StrictMode>,
);
