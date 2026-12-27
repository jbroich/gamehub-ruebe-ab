// Measures what the server process needs while four players play. Not part of the
// tests, and only for Linux: node test/measure.ts

import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { WebSocket } from "ws";
import { RoomMirror } from "../src/client/mirror.ts";
import type { ClientMessage, ServerMessage } from "../src/shared/messages.ts";
import { moveOnPlayground } from "../src/shared/playground.ts";
import { createWanderers } from "./network.ts";

const port = 18_080;
const origin = `http://localhost:${port}`;
const playerCount = 4;
const idleSeconds = 5;
/** Long enough for walking on the board and for a minigame. */
const playingSeconds = 45;

const participants = Array.from({ length: playerCount }, (_, position) => ({
  playerId: `player-${position}`,
  displayName: `Player ${position}`,
  host: position === 0,
}));

/** Knows just enough of the Game API for one session. */
const hub = createServer(async (request, response) => {
  let text = "";
  for await (const chunk of request) text += String(chunk);
  const answers: Record<string, () => unknown> = {
    "GET /session": () => ({ players: participants }),
    "POST /heartbeat": () => ({ action: "CONTINUE" }),
    "POST /tickets/redeem": () =>
      participants[Number((JSON.parse(text) as { ticket: string }).ticket)],
    "PUT /result": () => ({}),
  };
  const answer = answers[`${request.method} ${request.url}`]?.();
  response.writeHead(answer ? 200 : 404, {
    "Content-Type": "application/json",
  });
  response.end(JSON.stringify(answer ?? {}));
}).listen(0);
await once(hub, "listening");

const server = spawn(process.execPath, ["src/server/main.ts"], {
  env: {
    PORT: String(port),
    GAMEHUB_API_URL: `http://localhost:${(hub.address() as AddressInfo).port}`,
    GAMEHUB_INSTANCE_TOKEN: "token",
    GAMEHUB_PUBLIC_URL: origin,
    GAMEHUB_RETURN_URL: "http://localhost",
  },
  stdio: "inherit",
});

/** Seconds on a processor and memory in MiB, as Linux counts them. */
async function readUsage() {
  const folder = `/proc/${server.pid}`;
  const numbers = (await readFile(`${folder}/stat`, "utf8"))
    .replace(/^.*\) /, "")
    .split(" ");
  const status = await readFile(`${folder}/status`, "utf8");
  const memory = (name: string) =>
    Number(new RegExp(`${name}:\\s+(\\d+)`).exec(status)?.[1]) / 1024;
  return {
    // User and system time, 100 of them are a second.
    cpuSeconds: (Number(numbers[11]) + Number(numbers[12])) / 100,
    memory: memory("VmRSS"),
    largestMemory: memory("VmHWM"),
  };
}

async function measure(name: string, seconds: number): Promise<void> {
  const before = await readUsage();
  await sleep(seconds * 1000);
  const after = await readUsage();
  const share = (100 * (after.cpuSeconds - before.cpuSeconds)) / seconds;
  console.log(
    `${name}: ${share.toFixed(1)} % of one core,`,
    `${after.memory.toFixed(0)} MiB, at most ${after.largestMemory.toFixed(0)} MiB`,
  );
}

const readInput = createWanderers(1, { shoveShare: 0.3 });
const bytes = { sent: 0, received: 0 };

async function openPage(player: number) {
  const response = await fetch(`${origin}/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ ticket: String(player) }),
  });
  const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  const socket = new WebSocket(`${origin.replace("http", "ws")}/ws`, {
    headers: { Cookie: cookie, Origin: origin },
  });
  await once(socket, "open");
  const send = (message: ClientMessage) => {
    const text = JSON.stringify(message);
    bytes.sent += text.length;
    socket.send(text);
  };
  /** The pawns, as long as this player has one of them. */
  let mirror: RoomMirror | undefined;
  function show({ view }: Extract<ServerMessage, { type: "VIEW" }>) {
    if (view.phase.name !== "PLAYING") return;
    const { board, contest } = view.phase;
    if (board.decision) {
      const { kind, fallback } = board.decision;
      send({ type: "DECIDE", kind, choice: fallback });
    }
    const own = contest?.figures.indexOf(board.you) ?? -1;
    if (own < 0 || contest?.phase !== "PLAYING") mirror = undefined;
    else mirror ??= new RoomMirror({ own, move: moveOnPlayground, send });
  }
  socket.on("message", (data) => {
    const text = String(data);
    bytes.received += text.length;
    const message = JSON.parse(text) as ServerMessage;
    if (message.type === "VIEW") show(message);
    if (message.type === "SNAPSHOT") {
      mirror?.receive(message, performance.now());
    }
  });
  const frames = setInterval(() => {
    const now = performance.now();
    mirror?.advance(now, () => readInput(player, now));
  }, 16);
  socket.on("close", () => clearInterval(frames));
  return { socket, send };
}

try {
  while (!(await fetch(`${origin}/health`).catch(() => undefined))?.ok) {
    await sleep(100);
  }
  const pages = await Promise.all(
    participants.map((_, position) => openPage(position)),
  );
  await measure("In the waiting room", idleSeconds);
  pages[0]?.send({ type: "START" });
  bytes.sent = bytes.received = 0;
  await measure("During the game", playingSeconds);
  const perPage = (count: number) =>
    Math.round(count / playingSeconds / playerCount);
  console.log(
    `Per page: ${perPage(bytes.received)} bytes per second received,`,
    `${perPage(bytes.sent)} sent, without the headers of the network`,
  );
  for (const { socket } of pages) socket.terminate();
} finally {
  server.kill();
  hub.close();
  hub.closeAllConnections();
}
