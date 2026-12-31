/**
 * One minigame after the other against bots, without the hub, the board and the
 * network. Open it with `npx vite e2e/scene` at `/minigame.html`. What it
 * understands in its address:
 *
 *     game=shredder  which one, as on the server
 *     figures=4      how many take part, from two to six, unless it is a duel
 *     characters=5,2 who they are, by the position in `gang`
 *     you=1          the own figure, or -1 to watch
 *     seed=1         the same one leads to the same round
 *     skip=9         begins so many seconds later
 *     teams=2        so many of them play against the others, only for the looks
 *     district       with the district behind it, as in the game
 *     autoplay       a bot presses the keys of the own figure
 *     manual         time only passes when a test calls `minigame.pass`
 */
import { StrictMode, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/londrina-solid/latin-400.css";
import "@fontsource/londrina-solid/latin-900.css";
import "@fontsource-variable/outfit";
import "../../src/client/style.css";
import "../../src/client/hud.css";
import "../../src/client/touch/phone.css";
import { MinigameScreen } from "../../src/client/minigames/frame/MinigameScreen.tsx";
import { useContestNumber } from "../../src/client/minigames/frame/use-play.ts";
import { minigames as looks } from "../../src/client/minigames/list.ts";
import type { Minigame } from "../../src/client/minigames/minigame.ts";
import { DistrictStage } from "../../src/client/scene/DistrictStage.tsx";
import { markInput } from "../../src/client/touch/use-touch.ts";
import type { Contest } from "../../src/server/contest.ts";
import { minigames } from "../../src/server/minigames/list.ts";
import { createContestStarter } from "../../src/server/minigames/starter.ts";
import { Onlooker } from "../../src/server/onlooker.ts";
import type { MinigameRound } from "../../src/server/minigames/minigame.ts";
import type { Autopilot, Controls, Room } from "../../src/server/room.ts";
import type { ContestView } from "../../src/shared/contest.ts";
import type { ClientMessage, Snapshot } from "../../src/shared/messages.ts";
import { countGameSteps } from "../../src/shared/minigames/countdown.ts";
import { idle } from "../../src/shared/movement.ts";
import { createRandom } from "../../src/shared/random.ts";

declare global {
  interface Window {
    minigame: {
      /** Lets time pass, in frames of the given length. */
      pass: (milliseconds: number, frameMs?: number) => Promise<void>;
      /** Ends the current round, as if the board came back. */
      close: () => void;
      open: () => void;
      /** What the server knows about the current round. */
      contest: () => Contest | undefined;
    };
  }
}

const query = new URLSearchParams(location.search);
const game = query.get("game") ?? "shredder";
const you = Number(query.get("you") ?? 1);
const isDuel = minigames.some(({ id, kind }) => id === game && kind === "DUEL");
const kind = isDuel ? "DUEL" : "MINIGAME";
const figureCount = isDuel ? 2 : Number(query.get("figures") ?? 4);
const characters = query.get("characters")?.split(",").map(Number);
const teamSize = Number(query.get("teams") ?? 0);
const skippedMs = Number(query.get("skip") ?? 0) * 1000;
const hasBot = query.has("autoplay");
const readyAfterMs = 12_000;
const names = ["Mia", "Jonas", "Lena", "Tom", "Annegret", "Ben"];
const figures = Array.from({ length: figureCount }, (_, index) => index);

/** Takes the place of the server and of the connection to it. */
class LocalGame {
  readonly #start = createContestStarter({
    games: minigames
      .filter(({ id }) => id === game)
      .map((minigame) => ({
        ...minigame,
        create: (start) => (this.#round = minigame.create(start)),
      })),
  });
  #round: MinigameRound | undefined;
  #bot: Autopilot | undefined;
  #botStep = 0;
  readonly #random = createRandom(Number(query.get("seed") ?? 1));
  readonly #listeners = new Set<() => void>();
  #contest: Contest | undefined;
  #place: Controls | Onlooker | undefined;
  #showSnapshot: ((snapshot: Snapshot) => void) | undefined;
  /** The server is so much ahead of the page. */
  #lead = 0;
  #readyAt = Infinity;
  shown: { view: ContestView; receivedAt: number } | undefined;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  open(now: number): void {
    this.#contest = this.#start({
      request: { kind, figures },
      contestants: figures.map((figure) => ({
        figure,
        playerId: figure === you ? "you" : undefined,
      })),
      random: this.#random,
      now: now + this.#lead,
    });
    this.#readyAt = now + this.#lead + readyAfterMs;
    this.#lead += skippedMs;
    this.#place = undefined;
    this.#bot = undefined;
    this.#botStep = 0;
    this.advance(now);
  }

  get contest(): Contest | undefined {
    return this.#contest;
  }

  close(): void {
    this.#contest = undefined;
    this.#show(undefined);
  }

  advance(now: number): void {
    const contest = this.#contest;
    if (!contest) return;
    contest.advance(now + this.#lead);
    // Nobody presses a key in most of the tests and pictures.
    const isExplaining = contest.view.phase === "EXPLAINING";
    if (isExplaining && now + this.#lead > this.#readyAt) {
      contest.setReady?.(you);
    }
    if (contest.ranking) return this.open(now);
    const { room } = contest;
    const privateDetails = contest.privateDetailsFor?.(you);
    const view = { ...contest.view, privateDetails };
    const before = this.shown?.view;
    const isNews = !before || describe(view) !== describe(before);
    if (isNews) this.#show({ view, receivedAt: now });
    if (!room) return;
    this.#place ??= you >= 0 ? room.open("you") : new Onlooker(room);
    if (hasBot) this.#pressKeys(room);
    const snapshot = this.#place.takeSnapshot();
    if (snapshot) this.#showSnapshot?.(snapshot);
  }

  /** Like a player who sees what the server knows. */
  #pressKeys({ step, pawns }: Room): void {
    const { countdownSteps = 0 } = this.#contest?.view ?? {};
    const gameStep = countGameSteps(step, countdownSteps);
    if (gameStep === 0 || gameStep === this.#botStep) return;
    this.#botStep = gameStep;
    this.#bot ??= this.#round?.createBot({
      position: figures.indexOf(you),
      strength: "STRONG",
      random: createRandom(7),
    });
    const input = this.#bot?.(pawns, gameStep) ?? idle;
    holdKeys({
      KeyD: input.x > 0,
      KeyA: input.x < 0,
      KeyS: input.z > 0,
      KeyW: input.z < 0,
      Space: input.jump,
      KeyJ: input.shove,
    });
  }

  #show(shown: LocalGame["shown"]): void {
    this.shown = shown;
    for (const listener of this.#listeners) listener();
  }

  send(message: ClientMessage): void {
    if (message.type === "READY") this.#contest?.setReady?.(you);
    if (message.type === "INPUT") this.#place?.receive(message);
  }

  onSnapshot(showSnapshot: (snapshot: Snapshot) => void): () => void {
    this.#showSnapshot = showSnapshot;
    return () => {
      this.#showSnapshot = undefined;
    };
  }
}

const heldKeys = new Set<string>();

/** Only tells the page about keys that go down or up. */
function holdKeys(wanted: Readonly<Record<string, boolean>>): void {
  for (const [code, isHeld] of Object.entries(wanted)) {
    if (isHeld === heldKeys.has(code)) continue;
    if (isHeld) heldKeys.add(code);
    else heldKeys.delete(code);
    dispatchEvent(new KeyboardEvent(isHeld ? "keydown" : "keyup", { code }));
  }
}

/** Everything that changes, except for the time. */
function describe(view: ContestView): string {
  const { phase, unready, details, privateDetails } = view;
  return JSON.stringify([phase, unready, details, privateDetails]);
}

const local = new LocalGame();

/** Until there is a game with teams, this shows how the frame would look. */
function splitIntoTeams(minigame: Minigame): Minigame {
  const teams = [
    { name: "Die einen", positions: figures.slice(0, teamSize) },
    { name: "Die anderen", positions: figures.slice(teamSize) },
  ].map((team) => ({ ...team, task: "Gewinnt.", keys: minigame.keys }));
  return {
    ...minigame,
    keys: [],
    start: (...options) => ({ ...minigame.start(...options), teams }),
  };
}

const look = looks[game];
const minigame = look && teamSize > 0 ? splitIntoTeams(look) : look;

function Page() {
  const shown = useSyncExternalStore(local.subscribe, () => local.shown);
  return (
    <>
      {query.has("district") && <DistrictStage />}
      {shown && <Round {...shown} />}
    </>
  );
}

function Round({ view, receivedAt }: NonNullable<LocalGame["shown"]>) {
  const number = useContestNumber(view);
  if (!minigame) return <p>There is no such game</p>;
  return (
    <MinigameScreen
      key={number}
      minigame={minigame}
      contest={view}
      receivedAt={receivedAt}
      contenders={view.figures.map((figure) => ({
        figure,
        name: names[figure] ?? "",
        character: characters?.[figure] ?? figure,
      }))}
      you={you}
      connection={local}
    />
  );
}

/** Replaces the clock of the page, so that a test decides how it runs. */
function takeOverClock(): typeof window.minigame.pass {
  let now = 0;
  let waiting = new Map<number, FrameRequestCallback>();
  let lastRequest = 0;
  performance.now = () => now;
  window.requestAnimationFrame = (callback) => {
    waiting.set(++lastRequest, callback);
    return lastRequest;
  };
  window.cancelAnimationFrame = (request) => waiting.delete(request);
  return async (milliseconds, frameMs = 1000 / 30) => {
    const end = now + milliseconds;
    while (now < end) {
      now = Math.min(end, now + frameMs);
      local.advance(now);
      const callbacks = waiting;
      waiting = new Map();
      for (const callback of callbacks.values()) callback(now);
      // Everything else on the page goes on in between.
      await new Promise((resolve) => setTimeout(resolve));
    }
  };
}

const isManual = query.has("manual");
const pass = isManual
  ? takeOverClock()
  : () => Promise.reject(new Error("The clock runs by itself"));
// Like the server, which does not care whether somebody looks at the page.
if (!isManual) setInterval(() => local.advance(performance.now()), 1000 / 60);

window.minigame = {
  pass,
  close: () => local.close(),
  open: () => local.open(performance.now()),
  contest: () => local.contest,
};
markInput();
local.open(performance.now());
createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
