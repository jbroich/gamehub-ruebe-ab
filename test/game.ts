import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, onTestFinished, vi } from "vitest";
import { WebSocket } from "ws";
import type { StartContest } from "../src/server/contest.ts";
import { createGame } from "../src/server/game.ts";
import { startStandIn } from "./stand-in.ts";
import type { Choice, Decision } from "../src/shared/board.ts";
import type {
  ClientMessage,
  ServerMessage,
  View,
} from "../src/shared/messages.ts";

export const origin = "https://gs-1.play.example.com";
export const foreignOrigin = "https://gs-2.play.example.com";

const names = ["Mia", "Jonas", "Lena", "Tom", "Ida", "Paul"];

/** An open page of a player. */
export interface Player {
  cookie: string;
  socket: WebSocket;
  received: ServerMessage[];
  view: () => View | undefined;
  /** What the player sees of the running game. */
  playing: () => Extract<View["phase"], { name: "PLAYING" }> | undefined;
  sees: (phase: object) => Promise<void>;
  /** Whoever comes after the expected ones may be anyone. */
  seesPlayers: (expected: object[]) => Promise<void>;
  send: (message: ClientMessage) => void;
  /** Answers the open decision, if there is one. */
  decide: (choose?: (decision: Decision) => Choice) => void;
  /** Waits until both sides know everything the other one has sent. */
  sync: () => Promise<void>;
  disconnect: () => void;
}

/** Behaves as GAME_CONTRACT.md describes. The code `ticket-2` belongs to Jonas. */
async function startHub(playerCount: number) {
  const players = names.slice(0, playerCount).map((displayName, position) => ({
    playerId: `p_${displayName}`,
    displayName,
    host: position === 0,
  }));
  const usedTickets = new Set<string>();
  const hub = {
    url: "",
    results: [] as unknown[],
    action: "CONTINUE",
    available: true,
    heartbeats: 0,
  };
  const server = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += String(chunk);
    const answer = (status: number, body?: unknown) => {
      const type =
        status < 400 ? "application/json" : "application/problem+json";
      response.writeHead(status, { "Content-Type": type });
      response.end(body && JSON.stringify(body));
    };
    if (!hub.available) return answer(503);
    if (request.headers.authorization !== "Bearer instance-token") {
      return answer(401, { code: "TOKEN_INVALID" });
    }
    switch (`${request.method} ${request.url}`) {
      case "GET /game-api/v1/session":
        return answer(200, { players, someFutureField: 1 });
      case "POST /game-api/v1/heartbeat":
        hub.heartbeats++;
        return answer(200, { action: hub.action });
      case "POST /game-api/v1/tickets/redeem": {
        const { ticket } = JSON.parse(text) as { ticket: string };
        const player = players[Number(/^ticket-(\d)/.exec(ticket)?.[1]) - 1];
        if (!player || usedTickets.has(ticket)) {
          return answer(422, { code: "TICKET_INVALID" });
        }
        usedTickets.add(ticket);
        return answer(200, player);
      }
      case "PUT /game-api/v1/result":
        hub.results.push(JSON.parse(text));
        return answer(200);
      default:
        return answer(404, { code: "NOT_FOUND" });
    }
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  hub.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/game-api/v1`;
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return hub;
}

/** A running game whose clock only moves when the test says so. */
export async function startGame({
  players = 2,
  hubAvailable = true,
  silenceMs = 10_000,
  startContest = startStandIn as StartContest,
  seed = 1,
} = {}) {
  const hub = await startHub(players);
  hub.available = hubAvailable;
  let now = Date.parse("2027-01-10T19:30:00Z");
  const game = createGame({
    config: {
      port: 0,
      hubUrl: hub.url,
      instanceToken: "instance-token",
      publicOrigin: origin,
      returnUrl: "https://hub.example.com/lobby/1",
      pace: 1,
    },
    startContest,
    seed,
    now: () => now,
    heartbeatMs: 100,
    silenceMs,
  });
  const address = `http://127.0.0.1:${await game.listen()}`;
  onTestFinished(() => game.close());
  if (hubAvailable) {
    await vi.waitFor(async () =>
      expect((await fetch(`${address}/health`)).status).toBe(200),
    );
  }

  function pass(seconds: number) {
    now += seconds * 1000;
    game.advance();
  }

  function redeem(ticket: unknown, headers = {}) {
    return fetch(`${address}/join`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        ...headers,
      },
      body: JSON.stringify({ ticket }),
    });
  }

  function open(headers: Record<string, string>, autoPong = true) {
    const socket = new WebSocket(`${address.replace("http", "ws")}/ws`, {
      headers,
      autoPong,
    });
    onTestFinished(() => socket.terminate());
    return socket;
  }

  /** Returns the status with which the server refuses the connection. */
  function refusalOf(headers: Record<string, string>) {
    return new Promise<number | undefined>((resolve, reject) => {
      const socket = open(headers);
      socket.on("error", () => {});
      socket.on("open", () => reject(new Error("The connection was accepted")));
      socket.on("unexpected-response", (_, response) =>
        resolve(response.statusCode),
      );
    });
  }

  let tickets = 0;
  /** Player 1 is the host. */
  async function join(
    player: number,
    {
      cookie: existingCookie,
      autoPong,
    }: { cookie?: string; autoPong?: boolean } = {},
  ): Promise<Player> {
    let cookie = existingCookie;
    if (!cookie) {
      const response = await redeem(`ticket-${player}-${++tickets}`);
      expect(response.status).toBe(204);
      cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
    }
    const socket = open({ Cookie: cookie, Origin: origin }, autoPong);
    let latest: View | undefined;
    const received: ServerMessage[] = [];
    socket.on("message", (data) => {
      const message = JSON.parse(String(data)) as ServerMessage;
      received.push(message);
      if (message.type === "VIEW") latest = message.view;
    });
    await vi.waitFor(() => expect(latest).toBeDefined());

    const send = (message: ClientMessage) =>
      socket.send(JSON.stringify(message));

    return {
      cookie,
      socket,
      received,
      view: () => latest,
      sees: (phase: object) =>
        vi.waitFor(() => expect(latest?.phase).toMatchObject(phase)),
      seesPlayers: (expected: object[]) =>
        vi.waitFor(() =>
          expect(latest?.players.slice(0, expected.length)).toMatchObject(
            expected,
          ),
        ),
      playing: () =>
        latest?.phase.name === "PLAYING" ? latest.phase : undefined,
      send,
      decide: (choose = chooseFallback) => {
        const { phase } = latest ?? {};
        if (phase?.name !== "PLAYING" || !phase.board.decision) return;
        const { decision } = phase.board;
        send({ type: "DECIDE", kind: decision.kind, choice: choose(decision) });
      },
      sync: async () => {
        const answered = new Promise((resolve) => socket.once("pong", resolve));
        socket.ping();
        await answered;
      },
      disconnect: () => socket.terminate(),
    };
  }

  /** Lets time pass in small steps, while these players answer right away. */
  async function playUntil(
    pages: Player[],
    isReached: () => boolean,
    choose?: (decision: Decision) => Choice,
  ) {
    for (let steps = 0; steps < 10_000; steps++) {
      await Promise.all(pages.map((page) => page.sync()));
      if (isReached()) return;
      for (const page of pages) page.decide(choose);
      await Promise.all(pages.map((page) => page.sync()));
      pass(0.1);
    }
    throw new Error("This never happens");
  }

  return { address, hub, game, pass, redeem, refusalOf, join, playUntil };
}

function chooseFallback(decision: Decision): Choice {
  return decision.fallback;
}
