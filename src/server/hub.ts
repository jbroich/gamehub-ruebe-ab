import { setTimeout as sleep } from "node:timers/promises";
import type { Config } from "./config.ts";

export interface Participant {
  playerId: string;
  displayName: string;
  host: boolean;
}

export type Result =
  | { outcome: "ABORTED"; reason: string }
  | {
      outcome: "COMPLETED";
      players: {
        playerId: string;
        placement: number;
        score: number;
        finished: boolean;
      }[];
    };

const requestTimeoutMs = 5000;
const longestRetryDelayMs = 30_000;

class HubError extends Error {
  readonly status: number;

  constructor(operation: string, status: number, code: unknown) {
    super(`${operation} failed with ${status} ${String(code)}`);
    this.status = status;
  }

  /** Whether the same call may succeed later. */
  get temporary(): boolean {
    return this.status === 429 || this.status >= 500;
  }
}

/** Calls of the Game API, see GAME_CONTRACT.md in the GameHub repository. */
export class Hub {
  readonly #config: Config;

  constructor(config: Config) {
    this.#config = config;
  }

  async #call(method: string, path: string, body?: unknown): Promise<unknown> {
    const response = await fetch(this.#config.hubUrl + path, {
      method,
      headers: {
        Authorization: `Bearer ${this.#config.instanceToken}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
    const text = await response.text();
    if (response.ok) return text ? (JSON.parse(text) as unknown) : undefined;
    let code: unknown;
    try {
      code = (JSON.parse(text) as { code?: unknown }).code;
    } catch {
      // A proxy in between may answer with something else.
    }
    throw new HubError(`${method} ${path}`, response.status, code);
  }

  /** Tries again until it works or the hub finally refuses. */
  async #persist(
    method: string,
    path: string,
    signal: AbortSignal,
    body?: unknown,
  ): Promise<unknown> {
    for (let delay = 1000; ; delay = Math.min(delay * 2, longestRetryDelayMs)) {
      try {
        return await this.#call(method, path, body);
      } catch (error) {
        if (error instanceof HubError && !error.temporary) throw error;
        console.warn(`${method} ${path}: next attempt in ${delay / 1000} s`);
        await sleep(delay, undefined, { signal });
      }
    }
  }

  async participants(signal: AbortSignal): Promise<Participant[]> {
    const session = await this.#persist("GET", "/session", signal);
    return (session as { players: Participant[] }).players;
  }

  /** Returns nothing if the one-time code is not valid. */
  async redeem(ticket: string): Promise<Participant | undefined> {
    try {
      const player = await this.#call("POST", "/tickets/redeem", { ticket });
      return player as Participant;
    } catch (error) {
      if (error instanceof HubError && !error.temporary) return undefined;
      throw error;
    }
  }

  /** Returns whether the session goes on. An outage changes nothing. */
  async heartbeat(): Promise<boolean> {
    try {
      const answer = await this.#call("POST", "/heartbeat");
      return (answer as { action: string }).action !== "SHUTDOWN";
    } catch (error) {
      console.warn(`Heartbeat: ${String(error)}`);
      return true;
    }
  }

  async submit(result: Result, signal: AbortSignal): Promise<void> {
    await this.#persist("PUT", "/result", signal, result);
  }
}
