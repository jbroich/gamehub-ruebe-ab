/**
 * The end of an evening on the page of the game, without the hub and the
 * network: the last round, the show after it and the final page. Everything
 * before that is played by bots at once. Open it with `npx vite e2e/scene` at
 * `/show.html`. What it understands in its address:
 *
 *     figures=4      how many people take part, from two to six
 *     characters=5,2 who they are, by the position in `gang`
 *     rounds=8       and `tempo=EASY`, as in the waiting room
 *     seed=1         the same one leads to the same evening
 *     from=ROUND     begins with the last round instead of the show
 *     card           pretends that there is a graphics card, for the scene
 *     manual         time only passes when a test calls `show.pass`
 */
import { StrictMode, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/londrina-solid/latin-400.css";
import "@fontsource/londrina-solid/latin-900.css";
import "@fontsource-variable/outfit";
import { App } from "../../src/client/App.tsx";
import type { Screen } from "../../src/client/connection.ts";
import "../../src/client/style.css";
import "../../src/client/hud.css";
import { chooseForBot } from "../../src/server/bot.ts";
import type { Result } from "../../src/server/hub.ts";
import { Session } from "../../src/server/session.ts";
import type { BoardEvent, Tempo } from "../../src/shared/board.ts";
import {
  type ClientMessage,
  type RoundCount,
  withoutTime,
} from "../../src/shared/messages.ts";
import { createRandom } from "../../src/shared/random.ts";
import { startStandIn } from "../../test/stand-in.ts";

declare global {
  interface Window {
    show: {
      /** Lets time pass, in frames of the given length. */
      pass: (milliseconds: number, frameMs?: number) => Promise<void>;
      /** The same without any frames, which is quicker without a graphics card. */
      skip: (milliseconds: number) => void;
      /** Everything that has happened on the board so far. */
      events: () => readonly BoardEvent[];
      results: () => readonly Result[];
      /** What everybody else does with the key. */
      pressAsOthers: () => void;
      /** As if the page was opened once more. */
      reload: () => void;
    };
  }
}

const query = new URLSearchParams(location.search);
const names = ["Mia", "Jonas", "Lena", "Tom", "Annegret", "Ben"];
const count = Number(query.get("figures") ?? 4);
const people = names.slice(0, count);
const [you = ""] = people;
const characters = query.get("characters")?.split(",").map(Number);
const seed = Number(query.get("seed") ?? 1);
const beginning = query.get("from") === "ROUND" ? "ROUND_STARTED" : undefined;

/** Takes the place of the server and of the connection to it. */
class Evening {
  readonly #session: Session;
  readonly #random = createRandom(seed + 1);
  readonly results: Result[] = [];
  readonly #listeners = new Set<() => void>();
  /** The evening began so long before the page was opened. */
  #lead = 0;
  #events: readonly BoardEvent[] = [];
  #described = "";
  screen: Screen = { name: "CONNECTING", trouble: false };

  constructor() {
    this.#session = new Session({
      participants: people.map((displayName, position) => ({
        playerId: displayName,
        displayName,
        host: position === 0,
      })),
      now: () => performance.now() + this.#lead,
      random: createRandom(seed),
      startContest: startStandIn,
      fewestFigures: count,
      onResult: (result) => this.results.push(result),
    });
    for (const [position, name] of people.entries()) {
      this.#session.join(name);
      this.#session.connect(name);
      const character = characters?.[position] ?? position;
      this.#session.pickCharacter(name, character);
    }
    this.#session.setRounds(
      you,
      Number(query.get("rounds") ?? 8) as RoundCount,
    );
    this.#session.setTempo(you, (query.get("tempo") ?? "EASY") as Tempo);
    this.#session.start(you);
    for (const name of people) this.#session.setReady(name);
    while (!this.#hasBegun()) {
      this.#lead += 100;
      this.#play();
    }
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  #hasBegun(): boolean {
    // Whatever led here is news for the page, everything before is not.
    this.#events = this.#session.takeEvents();
    const { phase } = this.#session.viewFor(you);
    if (phase.name !== "PLAYING") return true;
    const { round, rounds, phase: act } = phase.board;
    return beginning ? round === rounds : act === "AWARDS";
  }

  /** Everybody is as quick and as clever as a bot. */
  #play(): void {
    this.#session.advance();
    for (const name of people) {
      const { phase } = this.#session.viewFor(name);
      if (phase.name !== "PLAYING" || !phase.board.decision) continue;
      const choice = chooseForBot(phase.board, this.#random);
      this.#session.decide(name, phase.board.decision.kind, choice);
    }
  }

  advance(): void {
    this.#play();
    const view = this.#session.viewFor(you);
    const events = this.#session.takeEvents();
    this.#events = [...this.#events, ...events];
    const described = withoutTime(view);
    if (events.length === 0 && described === this.#described) return;
    this.#described = described;
    this.#tell(view);
  }

  #tell(view: ReturnType<Session["viewFor"]>): void {
    this.screen = {
      name: "GAME",
      view,
      events: this.#events,
      history: [...this.#session.history],
      receivedAt: performance.now(),
      connected: true,
    };
    for (const listener of this.#listeners) listener();
  }

  /** The first view after that comes without anything that was before. */
  forget(): void {
    this.#events = [];
    this.#described = "";
    this.advance();
  }

  get history(): readonly BoardEvent[] {
    return this.#session.history;
  }

  readonly send = (message: ClientMessage): void => {
    if (message.type === "READY") this.#session.setReady(you);
  };

  pressAsOthers(): void {
    for (const name of people.slice(1)) this.#session.setReady(name);
  }
}

/** Replaces the clock of the page, so that a test decides how it runs. */
function takeOverClock(): Pick<typeof window.show, "pass" | "skip"> {
  let now = 0;
  let waiting = new Map<number, FrameRequestCallback>();
  let lastRequest = 0;
  performance.now = () => now;
  window.requestAnimationFrame = (callback) => {
    waiting.set(++lastRequest, callback);
    return lastRequest;
  };
  window.cancelAnimationFrame = (request) => waiting.delete(request);
  return {
    async pass(milliseconds, frameMs = 1000 / 30) {
      const end = now + milliseconds;
      while (now < end) {
        now = Math.min(end, now + frameMs);
        evening.advance();
        const callbacks = waiting;
        waiting = new Map();
        for (const callback of callbacks.values()) callback(now);
        // Everything else on the page goes on in between.
        await new Promise((resolve) => setTimeout(resolve));
      }
    },
    skip(milliseconds) {
      // A scene nobody sees does not wonder why it is so slow.
      hidePage(true);
      const end = now + milliseconds;
      while (now < end) {
        now = Math.min(end, now + 100);
        evening.advance();
      }
      hidePage(false);
    },
  };
}

/** As if somebody looked at another tab. */
function hidePage(isHidden: boolean): void {
  Object.defineProperty(document, "hidden", {
    value: isHidden,
    configurable: true,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

/** Only the name of the card tells the page that there is none. */
function pretendGraphicsCard(): void {
  const { prototype } = WebGL2RenderingContext;
  const read = prototype.getParameter;
  const unmaskedRenderer = 0x9246;
  prototype.getParameter = function (name: number): unknown {
    const isName = name === unmaskedRenderer || name === this.RENDERER;
    return isName ? "Test card" : read.call(this, name);
  };
}

if (query.has("card")) pretendGraphicsCard();
const isManual = query.has("manual");
const clock = isManual
  ? takeOverClock()
  : {
      pass: () => Promise.reject(new Error("The clock runs by itself")),
      skip: () => {},
    };
const evening = new Evening();
if (!isManual) setInterval(() => evening.advance(), 1000 / 30);

const root = createRoot(document.getElementById("root") as HTMLElement);

function Page() {
  const screen = useSyncExternalStore(evening.subscribe, () => evening.screen);
  return <App screen={screen} send={evening.send} />;
}

let visits = 0;
function open(): void {
  root.render(
    <StrictMode>
      <Page key={visits++} />
    </StrictMode>,
  );
}

window.show = {
  ...clock,
  events: () => evening.history,
  results: () => evening.results,
  pressAsOthers: () => evening.pressAsOthers(),
  reload: () => {
    evening.forget();
    open();
  },
};
evening.advance();
open();
