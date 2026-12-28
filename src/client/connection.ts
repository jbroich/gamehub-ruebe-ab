import type { BoardEvent } from "../shared/board.ts";
import {
  silenceLimitMs,
  type ClientMessage,
  type ServerMessage,
  type Snapshot,
  type View,
} from "../shared/messages.ts";

export type Screen =
  | { name: "CONNECTING"; trouble: boolean }
  /** Without a valid one-time code or cookie. */
  | { name: "DENIED" }
  | {
      name: "GAME";
      view: View;
      /**
       * Everything that happened while the page was open. Only grows, so whoever
       * remembers how many they know finds the news behind them. The view already
       * contains their outcome.
       */
      events: readonly BoardEvent[];
      /** Everything since the session began, no matter which page was open. */
      history: readonly BoardEvent[];
      /** When the view arrived, to count down from there. */
      receivedAt: number;
      connected: boolean;
    };

const retryMs = 2000;
/** One-time codes expire after a minute, more attempts are pointless. */
const ticketValidityMs = 60_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Takes the one-time code out of the address bar, so that nobody shares it. */
export function takeTicket(): string | null {
  const ticket = new URLSearchParams(location.hash.slice(1)).get(
    "gamehub_ticket",
  );
  history.replaceState(null, "", location.pathname);
  return ticket;
}

/** The address of the lobby, which still works once the game is gone. */
export function lobbyUrl(): string {
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="return-url"]',
  );
  return meta?.content ?? "/lobby";
}

/** Returns the status, or nothing if the game cannot be reached. */
async function statusOf(request: Promise<Response>) {
  try {
    return (await request).status;
  } catch {
    return undefined;
  }
}

/** The connection to the server for as long as the page is open. */
export class Connection {
  readonly #show: (screen: Screen) => void;
  #ticket: string | null;
  #ticketExpiresAt = performance.now() + ticketValidityMs;
  #socket: WebSocket | undefined;
  #lastGame: Extract<Screen, { name: "GAME" }> | undefined;
  #over = false;
  /** Whoever currently shows a room. */
  #showSnapshot: ((snapshot: Snapshot) => void) | undefined;

  constructor(ticket: string | null, show: (screen: Screen) => void) {
    this.#ticket = ticket;
    this.#show = show;
  }

  send(message: ClientMessage): void {
    if (this.#socket?.readyState !== WebSocket.OPEN) return;
    this.#socket.send(JSON.stringify(message));
  }

  /**
   * Passes on where the pawns are. They change too often for `show`. Returns a
   * function that stops it.
   */
  onSnapshot(showSnapshot: (snapshot: Snapshot) => void): () => void {
    this.#showSnapshot = showSnapshot;
    return () => {
      if (this.#showSnapshot === showSnapshot) this.#showSnapshot = undefined;
    };
  }

  /** Keeps the screen up to date until the game is over. */
  async run(): Promise<void> {
    while (!this.#over) {
      await this.#join();
      await this.#listen();
      if (this.#over) return;
      this.#show(
        this.#lastGame
          ? { ...this.#lastGame, connected: false }
          : { name: "CONNECTING", trouble: true },
      );
      const status = await statusOf(fetch("/me"));
      if (status === 401 && !this.#ticket) {
        return this.#show({ name: "DENIED" });
      }
      await wait(retryMs);
    }
  }

  /** Redeems the one-time code, unless that already happened. */
  async #join(): Promise<void> {
    if (!this.#ticket) return;
    const status = await statusOf(
      fetch("/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket: this.#ticket }),
      }),
    );
    const isDecided = status !== undefined && status < 500;
    // During an outage of the hub, a cookie from before may still work.
    if (isDecided || performance.now() > this.#ticketExpiresAt) {
      this.#ticket = null;
    }
  }

  /** Shows what the server sends until the connection is lost. */
  #listen(): Promise<void> {
    const socket = new WebSocket(
      `${location.origin.replace(/^http/, "ws")}/ws`,
    );
    this.#socket = socket;
    return new Promise<void>((resolve) => {
      let silence: ReturnType<typeof setTimeout> | undefined;
      const expectNews = () => {
        clearTimeout(silence);
        // A dead connection is not always closed, so silence counts as well.
        silence = setTimeout(finish, silenceLimitMs);
      };
      const finish = () => {
        clearTimeout(silence);
        socket.onclose = socket.onmessage = null;
        socket.close();
        resolve();
      };
      socket.onclose = finish;
      socket.onmessage = ({ data }: MessageEvent<string>) => {
        expectNews();
        const message = JSON.parse(data) as ServerMessage;
        if (message.type === "SNAPSHOT") this.#showSnapshot?.(message);
        if (message.type !== "VIEW") return;
        const { view, past } = message;
        this.#lastGame = {
          name: "GAME",
          view,
          events: [...(this.#lastGame?.events ?? []), ...message.events],
          history: [
            ...(past ?? this.#lastGame?.history ?? []),
            ...message.events,
          ],
          receivedAt: performance.now(),
          connected: true,
        };
        this.#show(this.#lastGame);
        // The hub removes the game soon, that is no lost connection.
        this.#over = ["FINISHED", "ABORTED"].includes(view.phase.name);
        if (this.#over) finish();
      };
      expectNews();
    });
  }
}
