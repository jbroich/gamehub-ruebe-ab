// Measures what the server process needs while six players play, or as many as
// asked for. Not part of the tests, and only for Linux: node test/measure.ts 4

import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { WebSocket } from "ws";
import { minigames } from "../src/client/minigames/list.ts";
import { RoomMirror } from "../src/client/mirror.ts";
import type { ClientMessage, ServerMessage } from "../src/shared/messages.ts";
import { waitForStart } from "../src/shared/minigames/countdown.ts";
import { createWanderers } from "./network.ts";

const port = 18_080;
const origin = `http://localhost:${port}`;
const playerCount = Number(process.argv[2] ?? 6);
/** Of the waiting room. */
const idleSeconds = 5;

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

/** Tells what happens until the promise is fulfilled. */
async function measure(name: string, isOver: Promise<unknown>): Promise<void> {
  const startedAt = performance.now();
  const before = await readUsage();
  sent.reset();
  received.reset();
  await isOver;
  const after = await readUsage();
  const seconds = (performance.now() - startedAt) / 1000;
  const share = (100 * (after.cpuSeconds - before.cpuSeconds)) / seconds;
  console.log(
    `${name}, ${seconds.toFixed(0)} s: ${share.toFixed(1)} % of one core,`,
    `${after.memory.toFixed(0)} MiB, at most ${after.largestMemory.toFixed(0)} MiB.`,
    `Each page received ${received.describe(seconds)}`,
    `and sent ${sent.describe(seconds)}`,
  );
}

/** Counts messages of all pages, without the headers of the network. */
class Traffic {
  #messages = 0;
  #bytes = 0;
  #largest = 0;

  add(text: string): void {
    const size = Buffer.byteLength(text);
    this.#messages++;
    this.#bytes += size;
    this.#largest = Math.max(this.#largest, size);
  }

  reset(): void {
    this.#messages = this.#bytes = this.#largest = 0;
  }

  describe(seconds: number): string {
    const perPage = (count: number) =>
      Math.round(count / seconds / playerCount);
    return (
      `${perPage(this.#messages)} messages with ${perPage(this.#bytes)} bytes` +
      ` per second, the largest with ${this.#largest} bytes`
    );
  }
}

const readInput = createWanderers(1, { shoveShare: 0.3 });
const sent = new Traffic();
const received = new Traffic();
/** What the first page shows, such as WAITING, ROLL or COUNTDOWN. */
let shownPhase = "";

async function reach(phase: string): Promise<void> {
  while (shownPhase !== phase) await sleep(50);
}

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
    sent.add(text);
    socket.send(text);
  };
  /** The pawns, as long as this player has one of them. */
  let mirror: RoomMirror | undefined;
  function show({ view }: Extract<ServerMessage, { type: "VIEW" }>) {
    if (view.phase.name !== "PLAYING") return;
    const { board, contest, intro } = view.phase;
    if (intro?.unready.includes(board.you)) send({ type: "READY" });
    if (player === 0) shownPhase = contest?.phase ?? board.phase;
    if (board.decision) {
      const { kind, fallback } = board.decision;
      send({ type: "DECIDE", kind, choice: fallback });
    }
    const own = contest?.figures.indexOf(board.you) ?? -1;
    if (own < 0 || !contest || contest.phase === "EXPLAINING") {
      mirror = undefined;
    } else if (!mirror) {
      const { details, figures, countdownSteps } = contest;
      const round = minigames[contest.game]?.start(details, figures.length);
      if (!round) throw new Error(`There is no ${contest.game}`);
      const move = waitForStart(round.move, countdownSteps);
      const { guessInput } = round;
      mirror = new RoomMirror({ own, move, guessInput, send });
    }
  }
  socket.on("message", (data) => {
    const text = String(data);
    received.add(text);
    const message = JSON.parse(text) as ServerMessage;
    if (message.type === "VIEW") show(message);
    if (message.type === "SNAPSHOT") {
      mirror?.receive(message, performance.now());
    }
  });
  const frames = setInterval(() => {
    const now = performance.now();
    // Whoever does not run against the belt would be out at once.
    mirror?.advance(now, () => ({ ...readInput(player, now), z: 1 }));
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
  console.log(`${playerCount} players`);
  await measure("In the waiting room", sleep(idleSeconds * 1000));
  pages[0]?.send({ type: "START" });
  await measure("On the board", reach("COUNTDOWN"));
  await measure("In Häcksler", reach("RANKING"));
  for (const { socket } of pages) socket.terminate();
} finally {
  server.kill();
  hub.close();
  hub.closeAllConnections();
}
