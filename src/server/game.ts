import { randomInt } from "node:crypto";
import { silenceLimitMs } from "../shared/messages.ts";
import { createRandom } from "../shared/random.ts";
import type { Config } from "./config.ts";
import type { StartContest } from "./contest.ts";
import { Hub, type Result } from "./hub.ts";
import { Session } from "./session.ts";
import { createWebServer } from "./web.ts";

export interface GameOptions {
  config: Config;
  startContest: StartContest;
  now?: () => number;
  /** The same seed and the same inputs lead to the same game. */
  seed?: number;
  heartbeatMs?: number;
  silenceMs?: number;
}

/** How soon pages learn that time changed something. */
const updateIntervalMs = 100;

/** One game for exactly one session of the hub. */
export function createGame(options: GameOptions) {
  const {
    config,
    startContest,
    // Only durations matter, and nobody corrects this clock during a game.
    now = () => performance.now(),
    seed = randomInt(2 ** 32),
    heartbeatMs = 15_000,
    silenceMs = silenceLimitMs,
  } = options;
  const hub = new Hub(config);
  const closed = new AbortController();
  const { signal } = closed;
  let session: Session | undefined;
  let updatedAt = -Infinity;
  const web = createWebServer({
    config,
    hub,
    silenceMs,
    session: () => session,
  });

  /** Has to be called more often than pawns take steps. */
  function advance(): void {
    session?.advance();
    web.sendSnapshots();
    // Comparing all views takes longer than moving the pawns.
    if (now() - updatedAt < updateIntervalMs) return;
    updatedAt = now();
    web.update();
  }

  function submit(result: Result): void {
    hub.submit(result, signal).catch((error: unknown) => {
      if (!signal.aborted) console.error(`Result: ${String(error)}`);
    });
  }

  async function heartbeat(): Promise<void> {
    if (await hub.heartbeat()) return;
    session?.shutDown();
    web.update();
  }

  void heartbeat();
  const heartbeats = setInterval(() => void heartbeat(), heartbeatMs);

  hub.participants(signal).then(
    (participants) => {
      session = new Session({
        participants,
        now,
        random: createRandom(seed),
        startContest,
        pace: config.pace,
        onResult: submit,
      });
    },
    (error: unknown) => {
      if (!signal.aborted) console.error(`Session: ${String(error)}`);
    },
  );

  return {
    advance,
    listen: () => web.listen(config.port),
    close: () => {
      closed.abort();
      clearInterval(heartbeats);
      return web.close();
    },
  };
}
