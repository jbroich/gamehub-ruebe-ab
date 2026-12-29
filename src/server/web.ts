import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { extname } from "node:path";
import type { Duplex } from "node:stream";
import { fileURLToPath } from "node:url";
import { WebSocketServer, type WebSocket } from "ws";
import type { BoardEvent } from "../shared/board.ts";
import {
  aliveIntervalMs,
  parseClientMessage,
  silenceLimitMs,
  type ServerMessage,
  type View,
} from "../shared/messages.ts";
import { stepMs } from "../shared/movement.ts";
import type { Config } from "./config.ts";
import type { Hub, Participant } from "./hub.ts";
import { Onlooker } from "./onlooker.ts";
import type { Controls, Room } from "./room.ts";
import type { Session } from "./session.ts";

const cookieName = "__Host-player";
const clientFolder = fileURLToPath(new URL("../../dist/", import.meta.url));
const largestBodyBytes = 10_000;
const largestMessageBytes = 1000;
/** Twice as many as a page with an accurate clock sends. */
const messagesPerSecond = 60;
/** After an interruption, all messages since then arrive at once. */
const largestBurst = (silenceLimitMs / 1000) * messagesPerSecond;

const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".woff2": "font/woff2",
};

/** For about half a minute, because connections do not stay as they are. */
const rememberedRoundTrips = 8;

/** An open page of a player. */
interface Page {
  playerId: string;
  socket: WebSocket;
  /** What the page already knows, to send only news. */
  sent: string;
  /** What it already knows that nobody else may know. */
  sentPrivately: string | undefined;
  lastHeard: number;
  /** When the last ping left, and how long the latest ones took. */
  pingedAt: number;
  roundTrips: number[];
  /** How many more messages it may send right now, and since when. */
  allowance: { messages: number; since: number };
  /** Its place in the current room, if there is one. */
  place?: Controls | Onlooker | undefined;
}

export function createWebServer(options: {
  config: Config;
  hub: Hub;
  /** How long an open page may be silent before it counts as closed. */
  silenceMs: number;
  /** Not available until the hub named the participants. */
  session: () => Session | undefined;
}) {
  const { config, hub } = options;
  const playerIds = new Map<string, string>();
  const pages = new Set<Page>();
  /** The room of the game that the pages already know, */
  let shownRoom: Room | undefined;
  /** and what they know about it. */
  let shownDetails: string | undefined;
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: largestMessageBytes,
  });
  const securityHeaders = {
    // Not every browser counts WebSockets as part of 'self'.
    "Content-Security-Policy": `default-src 'self'; connect-src 'self' ${config.publicOrigin.replace(/^http/, "ws")}; img-src 'self' data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  };

  function end(response: ServerResponse, status: number): void {
    response.writeHead(status, securityHeaders);
    response.end();
  }

  /** Tells every open page what changed for its player, and what happened. */
  function update(): void {
    const session = options.session();
    if (!session) return;
    const events = session.takeEvents();
    for (const page of pages) updatePage(page, session, events);
    shownRoom = session.room;
    shownDetails = JSON.stringify(session.contestDetails);
    sendSnapshots();
  }

  function updatePage(
    page: Page,
    session: Session,
    events: BoardEvent[],
  ): void {
    const view = session.viewFor(page.playerId);
    page.sentPrivately = describePrivately(page, session);
    const content = withoutTime(view);
    if (content === page.sent && events.length === 0) return;
    const isFirst = page.sent === "";
    page.sent = content;
    const { history } = session;
    // Whoever comes late also has to know what everybody else has seen.
    const past = history.slice(0, history.length - events.length);
    send(page.socket, {
      type: "VIEW",
      view,
      events,
      ...(isFirst && { past }),
    });
  }

  function describePrivately(
    { playerId }: Page,
    session: Session,
  ): string | undefined {
    return JSON.stringify(session.privateDetailsFor(playerId));
  }

  /** Tells every open page where the pawns are, if there are any. */
  function sendSnapshots(): void {
    const session = options.session();
    const room = session?.room;
    const details = JSON.stringify(session?.contestDetails);
    // Pages have to know which game it is before they see its pawns. The same goes
    // for its details, such as a signal that belongs to exactly this step.
    if (room !== shownRoom || details !== shownDetails) return update();
    for (const page of pages) {
      if (page.place?.room !== room) {
        page.place =
          room &&
          (session?.isInRoom(page.playerId)
            ? room.open(page.playerId)
            : new Onlooker(room));
      }
      // As soon as the public ones, but only this page. For the others, a
      // message at this moment would already say too much.
      if (room && describePrivately(page, session) !== page.sentPrivately) {
        updatePage(page, session, []);
      }
      // A page that cannot keep up gets a newer snapshot later, not all of them.
      if (page.socket.bufferedAmount > 0) continue;
      const snapshot = page.place?.takeSnapshot();
      if (snapshot) send(page.socket, snapshot);
    }
  }

  async function join(
    request: IncomingMessage,
    response: ServerResponse,
    session: Session,
  ): Promise<void> {
    const ticket = (await readJson(request))?.["ticket"];
    if (typeof ticket !== "string") return end(response, 400);
    let participant: Participant | undefined;
    try {
      participant = await hub.redeem(ticket);
    } catch {
      return end(response, 503);
    }
    if (!participant) return end(response, 422);
    const secret = randomBytes(32).toString("base64url");
    playerIds.set(secret, participant.playerId);
    session.join(participant.playerId);
    response.setHeader(
      "Set-Cookie",
      `${cookieName}=${secret}; Path=/; Secure; HttpOnly; SameSite=Lax`,
    );
    end(response, 204);
  }

  async function handle(
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    const session = options.session();
    const [path] = (request.url ?? "").split("?");
    switch (`${request.method} ${path}`) {
      case "GET /health":
        return end(response, session ? 200 : 503);
      case "GET /lobby":
        response.setHeader("Location", config.returnUrl);
        return end(response, 303);
      // A page cannot see why a WebSocket was refused, so it asks here.
      case "GET /me":
        return end(response, playerIds.has(secretOf(request)) ? 204 : 401);
      case "POST /join":
        if (!session) return end(response, 503);
        if (!hasOwnOrigin(request)) return end(response, 403);
        await join(request, response, session);
        return update();
      default:
        return serveClient(request, response);
    }
  }

  /** Browsers send the cookie even if another game on a sibling domain opens
   * the connection. */
  function hasOwnOrigin(request: IncomingMessage): boolean {
    return request.headers.origin === config.publicOrigin;
  }

  function secretOf(request: IncomingMessage): string {
    const cookie = request.headers.cookie
      ?.split("; ")
      .find((entry) => entry.startsWith(`${cookieName}=`));
    return cookie?.slice(cookieName.length + 1) ?? "";
  }

  function upgrade(
    request: IncomingMessage,
    stream: Duplex,
    head: Buffer,
  ): void {
    const refuse = (status: string) =>
      stream.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
    // Without a listener, a connection that breaks now would end the process.
    stream.on("error", () => stream.destroy());
    const session = options.session();
    if (request.url !== "/ws") return void refuse("404 Not Found");
    if (!session) return void refuse("503 Service Unavailable");
    if (!hasOwnOrigin(request)) return void refuse("403 Forbidden");
    const playerId = playerIds.get(secretOf(request));
    if (!playerId) return void refuse("401 Unauthorized");
    sockets.handleUpgrade(request, stream, head, (socket) =>
      openPage(socket, session, playerId),
    );
  }

  function openPage(
    socket: WebSocket,
    session: Session,
    playerId: string,
  ): void {
    const page: Page = {
      playerId,
      socket,
      sent: "",
      sentPrivately: undefined,
      lastHeard: Date.now(),
      pingedAt: performance.now(),
      roundTrips: [],
      allowance: { messages: largestBurst, since: performance.now() },
    };
    session.connect(playerId);
    // The new page starts with how things are now. What led there is only news
    // for the pages that are already open.
    update();
    pages.add(page);
    ping(page);
    socket.on("pong", () => {
      page.lastHeard = Date.now();
      page.roundTrips.push(performance.now() - page.pingedAt);
      if (page.roundTrips.length > rememberedRoundTrips) {
        page.roundTrips.shift();
      }
    });
    socket.on("message", (data) => {
      page.lastHeard = Date.now();
      if (!mayContinue(page)) return socket.close(1008, "Too many messages");
      const message = parseClientMessage(String(data));
      // Whatever the session refuses does not change anything.
      switch (message?.type) {
        case "PICK_CHARACTER":
          session.pickCharacter(playerId, message.character);
          return update();
        case "SET_ROUNDS":
          session.setRounds(playerId, message.rounds);
          return update();
        case "SET_TEMPO":
          session.setTempo(playerId, message.tempo);
          return update();
        case "START":
          session.start(playerId);
          return update();
        case "DECIDE":
          session.decide(playerId, message.kind, message.choice);
          return update();
        case "READY":
          session.setReady(playerId);
          return update();
        case "PRACTICE":
          session.setPracticing(playerId, message.isPracticing);
          return update();
        case "INPUT":
          // The last ones still arrive after the room is closed.
          return page.place?.receive(message, roundTripOf(page));
        default:
          return socket.close(1008, "Unknown message");
      }
    });
    socket.on("error", () => socket.terminate());
    socket.on("close", () => {
      pages.delete(page);
      page.place?.close();
      session.disconnect(playerId);
      update();
    });
    update();
  }

  async function serveClient(
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    // Only names Vite generates, so that no path leads out of the folder.
    const asset = /^\/(assets\/[\w.-]+\.\w+)$/.exec(request.url ?? "")?.[1];
    const isPage = request.url?.split("?")[0] === "/";
    if (request.method !== "GET" || (!asset && !isPage)) {
      return end(response, 404);
    }
    const file = asset ?? "index.html";
    let content: Buffer | string;
    try {
      content = await readFile(clientFolder + file);
    } catch {
      return end(response, 404);
    }
    if (!asset) {
      // The page needs the address even after the hub removed this server.
      const address = config.returnUrl
        .replaceAll("&", "&amp;")
        .replaceAll('"', "&quot;");
      content = content
        .toString("utf8")
        .replace('content="/lobby"', () => `content="${address}"`);
    }
    response.writeHead(200, {
      ...securityHeaders,
      "Content-Type": contentTypes[extname(file)] ?? "application/octet-stream",
      // The names of the assets change with their content, the page does not.
      "Cache-Control": asset
        ? "public, max-age=31536000, immutable"
        : "no-store",
    });
    response.end(content);
  }

  const server = createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      console.error(error);
      if (response.headersSent) response.destroy();
      else end(response, 500);
    });
  });
  server.on("upgrade", upgrade);

  const signsOfLife = setInterval(
    () => {
      for (const page of pages) {
        const { socket, lastHeard } = page;
        // A device without reception does not close its connection.
        if (Date.now() - lastHeard > options.silenceMs) socket.terminate();
        else {
          ping(page);
          send(socket, { type: "ALIVE" });
        }
      }
    },
    Math.min(aliveIntervalMs, options.silenceMs / 2),
  );

  return {
    update,
    sendSnapshots,
    listen: (port: number) =>
      new Promise<number>((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, () =>
          resolve((server.address() as AddressInfo).port),
        );
      }),
    close: () =>
      new Promise<void>((resolve) => {
        clearInterval(signsOfLife);
        for (const { socket } of pages) socket.terminate();
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

function ping(page: Page): void {
  page.pingedAt = performance.now();
  page.socket.ping();
}

/** The slowest of the latest ones, in steps. Unknown before the first pong. */
function roundTripOf({ roundTrips }: Page): number | undefined {
  if (roundTrips.length === 0) return undefined;
  return Math.max(...roundTrips) / stepMs;
}

/** Counts one more message of a page. */
function mayContinue({ allowance }: Page): boolean {
  const now = performance.now();
  const earned = ((now - allowance.since) / 1000) * messagesPerSecond;
  allowance.messages = Math.min(largestBurst, allowance.messages + earned) - 1;
  allowance.since = now;
  return allowance.messages >= 0;
}

function send(socket: WebSocket, message: ServerMessage): void {
  socket.send(JSON.stringify(message));
}

/** The remaining time alone is no news, browsers count down on their own. */
function withoutTime(view: View): string {
  return JSON.stringify(view, (key, value: unknown) =>
    key === "remainingMs" ? undefined : value,
  );
}

async function readJson(
  request: IncomingMessage,
): Promise<Record<string, unknown> | undefined> {
  let text = "";
  request.setEncoding("utf8");
  for await (const chunk of request as AsyncIterable<string>) {
    text += chunk;
    if (text.length > largestBodyBytes) return undefined;
  }
  try {
    const body: unknown = JSON.parse(text);
    return typeof body === "object" && body !== null
      ? (body as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}
