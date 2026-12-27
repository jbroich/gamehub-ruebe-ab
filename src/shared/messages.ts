// Everything that server and browser tell each other over the WebSocket.

import type { Input, Pawn } from "./movement.ts";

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

/** All pawns after one step of a room. */
export interface Snapshot {
  type: "SNAPSHOT";
  /**
   * Inputs carry the number of the step they are meant for, so this is also the
   * number of the last input the server applied.
   */
  step: number;
  /** In the order of `View.players`. */
  pawns: PackedPawn[];
  /**
   * Which input of this page came closest to being late since the previous
   * snapshot, and which step the server had finished by then. The page learns
   * from it how far it has to be ahead. Missing if no input arrived.
   */
  arrival?: { input: number; step: number };
}

export type ServerMessage =
  | { type: "VIEW"; view: View }
  /** Browsers do not show the protocol's own pings to the page. */
  | { type: "ALIVE" }
  | Snapshot;

export type ClientMessage = { type: "START" } | InputMessage;

/** What the player does during one step. Pages send one for every step. */
export interface InputMessage extends Omit<Input, "seenPawns"> {
  type: "INPUT";
  step: number;
  /** Which step of the other pawns was visible at that time. */
  seenStep: number;
}

/** How often the server sends a sign of life. */
export const aliveIntervalMs = 4000;
/** After this much silence, both sides consider the connection dead. */
export const silenceLimitMs = 10_000;

/** Snapshots are frequent, so they leave out the names of the values. */
type PackedPawn = [
  x: number,
  y: number,
  z: number,
  velocityX: number,
  velocityY: number,
  velocityZ: number,
  facingX: number,
  facingZ: number,
  staggerSteps: number,
  shoveCoolDownSteps: number,
];

export function packPawn(pawn: Pawn): PackedPawn {
  return [
    pawn.x,
    pawn.y,
    pawn.z,
    pawn.velocityX,
    pawn.velocityY,
    pawn.velocityZ,
    pawn.facingX,
    pawn.facingZ,
    pawn.staggerSteps,
    pawn.shoveCoolDownSteps,
  ];
}

export function unpackPawn(packed: PackedPawn): Pawn {
  const [
    x,
    y,
    z,
    velocityX,
    velocityY,
    velocityZ,
    facingX,
    facingZ,
    staggerSteps,
    shoveCoolDownSteps,
  ] = packed;
  return {
    x,
    y,
    z,
    velocityX,
    velocityY,
    velocityZ,
    facingX,
    facingZ,
    staggerSteps,
    shoveCoolDownSteps,
  };
}

/** Returns nothing if the text is no message a browser may send. */
export function parseClientMessage(text: string): ClientMessage | undefined {
  let message: unknown;
  try {
    message = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof message !== "object" || message === null) return undefined;
  const fields = message as Record<string, unknown>;
  const fieldCount = Object.keys(fields).length;
  switch (fields["type"]) {
    case "START":
      return fieldCount === 1 ? { type: "START" } : undefined;
    case "INPUT": {
      const { step, seenStep, x, z, jump, shove } = fields;
      const isValid =
        fieldCount === 7 &&
        isStep(step) &&
        isStep(seenStep) &&
        isDirection(x) &&
        isDirection(z) &&
        typeof jump === "boolean" &&
        typeof shove === "boolean";
      return isValid
        ? { type: "INPUT", step, seenStep, x, z, jump, shove }
        : undefined;
    }
    default:
      return undefined;
  }
}

function isStep(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function isDirection(value: unknown): value is number {
  return typeof value === "number" && value >= -1 && value <= 1;
}
