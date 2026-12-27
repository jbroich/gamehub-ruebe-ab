import { silenceLimitMs } from "../shared/messages.ts";
import type { Config } from "./config.ts";
import { Hub, type Result } from "./hub.ts";
import { Session } from "./session.ts";
import { createWebServer } from "./web.ts";

export interface GameOptions {
  config: Config;
  now?: () => number;
  heartbeatMs?: number;
  silenceMs?: number;
}

/** One game for exactly one session of the hub. */
export function createGame(options: GameOptions) {
  const {
    config,
    now = Date.now,
    heartbeatMs = 15_000,
    silenceMs = silenceLimitMs,
  } = options;
  const hub = new Hub(config);
  const closed = new AbortController();
  const { signal } = closed;
  let session: Session | undefined;
  const web = createWebServer({
    config,
    hub,
    silenceMs,
    session: () => session,
  });

  function advance(): void {
    session?.advance();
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
      session = new Session({ participants, now, onResult: submit });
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
