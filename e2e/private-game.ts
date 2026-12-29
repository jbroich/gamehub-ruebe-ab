import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { build } from "vite";
import { WebSocket } from "ws";
import { createGame } from "../src/server/game.ts";
import { createContestStarter } from "../src/server/minigames/starter.ts";
import type { ClientMessage, ServerMessage } from "../src/shared/messages.ts";

/** Everything without a decision runs that much faster, like in the pipeline. */
const pace = 8;

async function listen(server: Server): Promise<number> {
  server.listen(0);
  await once(server, "listening");
  return (server.address() as AddressInfo).port;
}

/** Asks for a port that nobody uses, and gives it back. */
async function findFreePort(): Promise<number> {
  const server = createServer();
  const port = await listen(server);
  server.close();
  return port;
}

/**
 * A game for as many players as a test needs. The mock hub of the pipeline only
 * ever has two, so this one brings a hub that knows just enough for a session.
 * The one-time code of a player is their position in `names`.
 */
export async function startPrivateGame(names: readonly string[]) {
  // The server delivers the page as it is built for real players.
  await build({ logLevel: "error" });
  const players = names.map((displayName, position) => ({
    playerId: `player-${position}`,
    displayName,
    host: position === 0,
  }));
  const hub = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += String(chunk);
    const answers: Record<string, () => unknown> = {
      "GET /session": () => ({ players }),
      "POST /heartbeat": () => ({ action: "CONTINUE" }),
      "POST /tickets/redeem": () =>
        players[Number((JSON.parse(text) as { ticket: string }).ticket)],
      "PUT /result": () => ({}),
    };
    const answer = answers[`${request.method} ${request.url}`]?.();
    const type = { "Content-Type": "application/json" };
    response.writeHead(answer ? 200 : 404, type);
    response.end(JSON.stringify(answer ?? {}));
  });
  const hubPort = await listen(hub);
  const port = await findFreePort();
  const address = `http://localhost:${port}`;
  const game = createGame({
    config: {
      port,
      hubUrl: `http://localhost:${hubPort}`,
      instanceToken: "token",
      publicOrigin: address,
      returnUrl: address,
      pace,
    },
    startContest: createContestStarter(),
  });
  await game.listen();
  const clock = setInterval(() => game.advance(), 10);
  const sockets: WebSocket[] = [];

  /** Somebody without a page, who takes whatever comes after some seconds. */
  async function joinWithoutPage(player: number): Promise<void> {
    const response = await fetch(`${address}/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: address },
      body: JSON.stringify({ ticket: String(player) }),
    });
    const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
    const socket = new WebSocket(`${address.replace("http", "ws")}/ws`, {
      headers: { Cookie: cookie, Origin: address },
    });
    sockets.push(socket);
    socket.on("message", (data) => {
      const message = JSON.parse(String(data)) as ServerMessage;
      if (message.type !== "VIEW") return;
      const { phase } = message.view;
      if (phase.name !== "PLAYING") return;
      const { unready } = phase.intro ?? phase.contest ?? {};
      if (unready?.includes(phase.board.you)) {
        const ready: ClientMessage = { type: "READY" };
        socket.send(JSON.stringify(ready));
      }
      if (!phase.board.decision) return;
      const { kind, fallback } = phase.board.decision;
      const answer: ClientMessage = { type: "DECIDE", kind, choice: fallback };
      socket.send(JSON.stringify(answer));
    });
    await once(socket, "open");
  }

  async function close(): Promise<void> {
    clearInterval(clock);
    for (const socket of sockets) socket.terminate();
    await game.close();
    hub.closeAllConnections();
    hub.close();
  }

  return {
    joinWithoutPage,
    close,
    /** Opens the game like the lobby does. */
    addressFor: (player: number) => `${address}/#gamehub_ticket=${player}`,
  };
}
