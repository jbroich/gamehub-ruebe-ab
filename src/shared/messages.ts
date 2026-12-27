// Everything that server and browser tell each other over the WebSocket.

export interface PlayerView {
  name: string;
  host: boolean;
  you: boolean;
  /** Whether the player ever opened the game. */
  joined: boolean;
  present: boolean;
}

export interface RankedPlayer {
  name: string;
  you: boolean;
  placement: number;
  /** False if the player left early or never joined. */
  finished: boolean;
}

export type PhaseView =
  | {
      name: "WAITING";
      /** Whether this player may start right now. */
      canStart: boolean;
      /** Whether this player is the one who decides when to start. */
      inCharge: boolean;
    }
  | { name: "PLAYING"; remainingMs: number }
  | { name: "FINISHED"; ranking: RankedPlayer[] }
  | { name: "ABORTED"; reason: string };

export interface View {
  players: PlayerView[];
  phase: PhaseView;
}

export type ServerMessage =
  | { type: "VIEW"; view: View }
  /** Browsers do not show the protocol's own pings to the page. */
  | { type: "ALIVE" };

export type ClientMessage = { type: "START" };

/** How often the server sends a sign of life. */
export const aliveIntervalMs = 4000;
/** After this much silence, both sides consider the connection dead. */
export const silenceLimitMs = 10_000;

/** Returns nothing if the text is no message a browser may send. */
export function parseClientMessage(text: string): ClientMessage | undefined {
  try {
    const message: unknown = JSON.parse(text);
    if (typeof message !== "object" || message === null) return undefined;
    return "type" in message && message.type === "START"
      ? { type: "START" }
      : undefined;
  } catch {
    return undefined;
  }
}
